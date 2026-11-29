import { textSimilarity } from './similarity';

export const DEDUPLICATION_RULES = {
  /** Mesma empresa e mesmo título: basta a descrição ser parecida. */
  minSimilarityWithCompany: 0.5,
  /** Sem a empresa em um dos lados, a descrição precisa ser quase igual. */
  minSimilarityWithoutCompany: 0.8,
  /** Vagas publicadas com mais que isto de distância são oportunidades distintas. */
  maxDaysApart: 90,
} as const;

export interface DeduplicationCandidate {
  normalizedTitle: string;
  normalizedCompany: string | null;
  description: string;
}

/** Duas publicações descrevem a mesma vaga? Decide por empresa, título e texto. */
export function isDuplicate(a: DeduplicationCandidate, b: DeduplicationCandidate): boolean {
  if (!a.normalizedTitle || a.normalizedTitle !== b.normalizedTitle) return false;

  const bothHaveCompany = a.normalizedCompany !== null && b.normalizedCompany !== null;
  if (bothHaveCompany && a.normalizedCompany !== b.normalizedCompany) return false;

  const threshold = bothHaveCompany
    ? DEDUPLICATION_RULES.minSimilarityWithCompany
    : DEDUPLICATION_RULES.minSimilarityWithoutCompany;
  return textSimilarity(a.description, b.description) >= threshold;
}
