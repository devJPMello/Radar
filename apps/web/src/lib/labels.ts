import type {
  ApplicationStage,
  ClosedReason,
  ContractType,
  ExclusionReason,
  JobAlert,
  ResumeSection,
  SeniorityLevel,
  ViolationKind,
  WorkModel,
} from '@radar/shared';

export const LEVEL_LABELS: Record<SeniorityLevel, string> = {
  INTERN: 'Estágio',
  JUNIOR: 'Júnior',
  MID: 'Pleno',
  SENIOR: 'Sênior',
};

export const WORK_MODEL_LABELS: Record<WorkModel, string> = {
  REMOTE: 'Remoto',
  HYBRID: 'Híbrido',
  ONSITE: 'Presencial',
};

export const CONTRACT_LABELS: Record<ContractType, string> = {
  CLT: 'CLT',
  PJ: 'PJ',
  INTERNSHIP: 'Contrato de estágio',
};

export const STAGE_LABELS: Record<ApplicationStage, string> = {
  SAVED: 'Salva',
  APPLIED: 'Aplicada',
  INTERVIEW: 'Entrevista',
  TECHNICAL_TEST: 'Teste técnico',
  OFFER: 'Proposta',
  CLOSED: 'Encerrada',
};

export const CLOSED_REASON_LABELS: Record<ClosedReason, string> = {
  ACCEPTED: 'Proposta aceita',
  REJECTED: 'Recusada',
  WITHDRAWN: 'Desisti',
  NO_RESPONSE: 'Sem resposta',
};

export const ALERT_LABELS: Record<JobAlert, string> = {
  JUNIOR_ONLY_IN_TITLE: 'Júnior só no título',
  SALARY_NOT_INFORMED: 'Salário não informado',
  OLD_POSTING: 'Vaga antiga',
};

export const EXCLUSION_LABELS: Record<ExclusionReason, string> = {
  ENGLISH_REQUIRED: 'Exige inglês',
  LEVEL_MISMATCH: 'Nível distante do que você busca',
  WORK_MODEL_MISMATCH: 'Modelo de trabalho fora das suas preferências',
  CONTRACT_MISMATCH: 'Regime fora das suas preferências',
  SALARY_BELOW_MINIMUM: 'Salário abaixo do seu mínimo',
};

export const SECTION_LABELS: Record<ResumeSection, string> = {
  SUMMARY: 'Resumo',
  EXPERIENCE: 'Experiência',
  PROJECTS: 'Projetos',
  SKILLS: 'Habilidades',
};

export const VIOLATION_LABELS: Record<ViolationKind, string> = {
  TECHNOLOGY: 'tecnologia',
  NUMBER: 'número',
  CLAIM: 'afirmação',
  NAME: 'nome',
  COMPANY: 'empresa',
  ROLE: 'cargo ou senioridade',
  DATE: 'data',
  EDUCATION: 'formação',
  CERTIFICATION: 'certificação',
  STRUCTURE: 'alteração não permitida',
};

const FAILURE_LABELS: Record<string, string> = {
  JOB_CHANGED: 'O texto da vaga mudou durante o pedido.',
  AI_INVALID_RESPONSE: 'A análise falhou: a IA respondeu em um formato inesperado.',
  AI_DAILY_LIMIT_REACHED: 'O limite diário de uso da IA acabou. Tente amanhã.',
  AI_PROVIDER_ERROR: 'O provedor de IA está indisponível no momento.',
  AI_NOT_CONFIGURED: 'Nenhum provedor de IA está configurado.',
  NOT_A_RESUME: 'O arquivo não parece ser um currículo.',
  QUEUE_UNAVAILABLE: 'Não foi possível processar agora.',
};

export const failureLabel = (
  code: string | null,
  fallback = 'Não foi possível ler o currículo.',
): string => (code && FAILURE_LABELS[code]) || fallback;
