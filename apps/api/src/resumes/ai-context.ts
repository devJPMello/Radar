import type { ResumeContent } from '@radar/shared';

import {
  buildJobExtractionPrompt,
  type JobText,
} from '../analysis/extraction/job-extraction.prompt';

/** O que a IA recebe para comparar uma pessoa com uma vaga. */
export interface ResumeJobContext {
  resume: ResumeContent;
  profileSkills: string[];
  job: JobText;
  requirements: string[];
}

/** Impede que o conteúdo feche o delimitador e passe por instrução. */
const wrap = (tag: string, content: string) =>
  `<${tag}>\n${content.replaceAll(`</${tag}>`, '')}\n</${tag}>`;

/** Nome, e-mail, telefone e links não ajudam a comparar: não são enviados. */
export function resumeForAi({ basics, ...content }: ResumeContent) {
  return { headline: basics.headline, ...content };
}

export function buildResumeJobPrompt(
  { resume, profileSkills, job, requirements }: ResumeJobContext,
  gaps: string[] = [],
): string {
  return [
    wrap('curriculo', JSON.stringify(resumeForAi(resume), null, 2)),
    wrap('perfil', `Tecnologias declaradas: ${profileSkills.join(', ') || 'nenhuma'}`),
    buildJobExtractionPrompt(job),
    requirements.length > 0 && wrap('requisitos', requirements.join('\n')),
    gaps.length > 0 && wrap('lacunas', gaps.join('\n')),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Regra obrigatória de todo texto escrito em nome da pessoa. */
export const NEVER_INVENT_RULE = `REGRA OBRIGATÓRIA: nunca invente experiência, tecnologia, cargo, empresa, data, formação, certificação, idioma, número ou resultado. Você só pode reescrever, reordenar e destacar o que já existe no currículo base ou no perfil. O que a vaga pede e a pessoa não tem é uma lacuna: não mencione, nem como interesse ou estudo. A resposta é conferida por código, e o que não existir no currículo base é bloqueado.`;
