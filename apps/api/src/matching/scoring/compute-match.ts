import type { ExclusionReason, JobAnalysis, Preferences, SeniorityLevel } from '@radar/shared';

import { contentHash } from '../../common/hash';
import { toMonthlyBrl } from './salary';
import type { ScoringConfig } from './scoring-config';
import { compareSkills } from './skills';

/** Mudou a lógica, aumente: os matches antigos são recalculados. */
const ALGORITHM_VERSION = 1;

const LEVEL_ORDER: Record<SeniorityLevel, number> = { INTERN: 0, JUNIOR: 1, MID: 2, SENIOR: 3 };

export interface Candidate {
  preferences: Preferences;
  /** Tecnologias do currículo base e das preferências. */
  skills: string[];
}

export interface MatchResult {
  score: number;
  stackScore: number | null;
  levelScore: number | null;
  similarityScore: number | null;
  salaryScore: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  isEligible: boolean;
  exclusionReasons: ExclusionReason[];
}

export interface MatchInput {
  candidate: Candidate;
  job: JobAnalysis;
  /** Semelhança de cosseno entre os embeddings, se ambos existirem. */
  similarity: number | null;
}

export function scoringVersion(config: ScoringConfig): string {
  return contentHash({ algorithm: ALGORITHM_VERSION, config }).slice(0, 16);
}

/** Distância até o nível procurado mais próximo. */
function levelDistance(preferences: Preferences, job: JobAnalysis): number | null {
  if (!job.realLevel || !preferences.levels.length) return null;
  const level = LEVEL_ORDER[job.realLevel];
  return Math.min(...preferences.levels.map((wanted) => Math.abs(LEVEL_ORDER[wanted] - level)));
}

function levelScore(distance: number | null, config: ScoringConfig): number | null {
  if (distance === null) return null;
  if (distance === 0) return 100;
  return distance === 1 ? config.level.adjacentScore : 0;
}

function similarityScore(similarity: number | null, config: ScoringConfig): number | null {
  if (similarity === null) return null;
  const { floor, ceiling } = config.similarity;
  return clamp(((similarity - floor) / (ceiling - floor)) * 100);
}

/**
 * 100 se todo o intervalo oferecido atende o mínimo; de 50 a 100 se só parte
 * atende; 0 se nem o teto alcança.
 */
function salaryScore(
  { preferences, job }: { preferences: Preferences; job: JobAnalysis },
  config: ScoringConfig,
): { score: number | null; belowMinimum: boolean } {
  const range = toMonthlyBrl(job.salary, config.salary);
  const wanted = preferences.minSalary;
  if (!range || !wanted) return { score: null, belowMinimum: false };

  if (range.low >= wanted) return { score: 100, belowMinimum: false };
  if (range.high < wanted) return { score: 0, belowMinimum: true };
  const share = (range.high - wanted) / (range.high - range.low);
  return { score: clamp(50 + 50 * share), belowMinimum: false };
}

/** Filtros eliminatórios. Dado desconhecido nunca elimina. */
function exclusions(
  preferences: Preferences,
  job: JobAnalysis,
  distance: number | null,
  belowMinimum: boolean,
  config: ScoringConfig,
): ExclusionReason[] {
  const reasons: ExclusionReason[] = [];
  const { workModels, contractTypes, levels } = preferences;
  // Quem procura estágio aceita contrato de estágio.
  const acceptedContracts = levels.includes('INTERN')
    ? [...contractTypes, 'INTERNSHIP']
    : contractTypes;

  if (job.requiresEnglish && !preferences.acceptsEnglish) reasons.push('ENGLISH_REQUIRED');
  if (distance !== null && distance >= config.level.exclusionDistance) {
    reasons.push('LEVEL_MISMATCH');
  }
  if (job.workModel && workModels.length && !workModels.includes(job.workModel)) {
    reasons.push('WORK_MODEL_MISMATCH');
  }
  if (job.contractType && contractTypes.length && !acceptedContracts.includes(job.contractType)) {
    reasons.push('CONTRACT_MISMATCH');
  }
  if (belowMinimum) reasons.push('SALARY_BELOW_MINIMUM');
  return reasons;
}

/** Score de 0 a 100 de uma vaga para uma pessoa. Função pura. */
export function computeMatch(
  { candidate, job, similarity }: MatchInput,
  config: ScoringConfig,
): MatchResult {
  const { preferences } = candidate;
  const skills = compareSkills(job.stack, candidate.skills);
  const total = skills.matched.length + skills.missing.length;
  const distance = levelDistance(preferences, job);
  const salary = salaryScore({ preferences, job }, config);

  const components = {
    stack: total ? clamp((skills.matched.length / total) * 100) : null,
    level: levelScore(distance, config),
    similarity: similarityScore(similarity, config),
    salary: salary.score,
  };
  const keys = Object.keys(components) as (keyof typeof components)[];
  const totalWeight = keys.reduce((sum, key) => sum + config.weights[key], 0);
  const weighted = keys.reduce(
    (sum, key) => sum + config.weights[key] * (components[key] ?? config.missingComponentScore),
    0,
  );
  const exclusionReasons = exclusions(preferences, job, distance, salary.belowMinimum, config);

  return {
    score: clamp(weighted / totalWeight),
    stackScore: components.stack,
    levelScore: components.level,
    similarityScore: components.similarity,
    salaryScore: components.salary,
    matchedSkills: skills.matched,
    missingSkills: skills.missing,
    isEligible: exclusionReasons.length === 0,
    exclusionReasons,
  };
}

function clamp(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)));
}
