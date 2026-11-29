import { fold } from '../../ingestion/deduplication/text-normalization';

/** Grafias diferentes da mesma tecnologia. As chaves não têm espaço, ponto ou traço. */
const ALIASES: Record<string, string> = {
  js: 'javascript',
  ecmascript: 'javascript',
  ts: 'typescript',
  node: 'nodejs',
  reactjs: 'react',
  vuejs: 'vue',
  angularjs: 'angular',
  next: 'nextjs',
  nest: 'nestjs',
  expressjs: 'express',
  postgres: 'postgresql',
  mongo: 'mongodb',
  k8s: 'kubernetes',
  golang: 'go',
  dotnet: 'net',
  csharp: 'c#',
  html5: 'html',
  css3: 'css',
  tailwindcss: 'tailwind',
  amazonwebservices: 'aws',
  googlecloud: 'gcp',
  googlecloudplatform: 'gcp',
  microsoftazure: 'azure',
  restapi: 'rest',
  restapis: 'rest',
  apirest: 'rest',
  apisrest: 'rest',
  restful: 'rest',
  springframework: 'spring',
  rubyonrails: 'rails',
  mssql: 'sqlserver',
};

/** Quem sabe a chave sabe também os valores. Só relações sem controvérsia. */
const IMPLIES: Record<string, string[]> = {
  typescript: ['javascript'],
  postgresql: ['sql'],
  mysql: ['sql'],
  mariadb: ['sql'],
  sqlserver: ['sql'],
  oracle: ['sql'],
  nextjs: ['react'],
  nestjs: ['nodejs'],
  express: ['nodejs'],
  springboot: ['spring', 'java'],
  spring: ['java'],
  django: ['python'],
  flask: ['python'],
  fastapi: ['python'],
  rails: ['ruby'],
  laravel: ['php'],
  aspnet: ['net'],
};

/** Forma comparável de uma tecnologia: "Node.js", "node JS" e "NodeJS" coincidem. */
export function canonicalSkill(name: string): string {
  const compact = fold(name)
    // Versões não mudam a tecnologia: "Java 17", "Angular 18+".
    .replace(/\s+v?\d+(\.\d+)*\+?$/, '')
    .replace(/[\s._-]+/g, '');
  return ALIASES[compact] ?? compact;
}

export interface SkillComparison {
  matched: string[];
  missing: string[];
}

/** Separa as tecnologias da vaga entre as que a pessoa tem e as que faltam. */
export function compareSkills(jobStack: string[], userSkills: string[]): SkillComparison {
  const owned = new Set(
    userSkills.map(canonicalSkill).flatMap((skill) => [skill, ...(IMPLIES[skill] ?? [])]),
  );
  const result: SkillComparison = { matched: [], missing: [] };
  const seen = new Set<string>();

  for (const skill of jobStack) {
    const key = canonicalSkill(skill);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result[owned.has(key) ? 'matched' : 'missing'].push(skill);
  }
  return result;
}
