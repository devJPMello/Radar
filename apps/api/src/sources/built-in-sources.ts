import type { SourceType } from '../generated/prisma/enums';

export interface SourceDefinition {
  key: string;
  name: string;
  type: SourceType;
  config: Record<string, string | number>;
}

export const MANUAL_SOURCE_KEY = 'manual';

/** Criadas na inicialização. Depois disso, a configuração do banco prevalece. */
export const BUILT_IN_SOURCES: SourceDefinition[] = [
  {
    key: 'github:frontendbr/vagas',
    name: 'frontendbr/vagas (GitHub)',
    type: 'GITHUB_ISSUES',
    config: { repository: 'frontendbr/vagas', intervalHours: 4 },
  },
  {
    key: 'github:backend-br/vagas',
    name: 'backend-br/vagas (GitHub)',
    type: 'GITHUB_ISSUES',
    config: { repository: 'backend-br/vagas', intervalHours: 4 },
  },
  {
    key: 'remotive',
    name: 'Remotive',
    type: 'REMOTIVE',
    // Seis horas: no máximo quatro consultas por dia, como a Remotive pede.
    config: { intervalHours: 6 },
  },
  { key: MANUAL_SOURCE_KEY, name: 'Cadastro manual', type: 'MANUAL', config: {} },
];
