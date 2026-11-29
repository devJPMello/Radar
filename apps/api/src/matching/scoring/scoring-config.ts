import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { z } from 'zod';

const score = z.number().min(0).max(100);

/** Descrição dos campos no README, na seção sobre o cálculo do score. */
export const scoringConfigSchema = z.strictObject({
  weights: z
    .strictObject({
      stack: z.number().min(0),
      level: z.number().min(0),
      similarity: z.number().min(0),
      salary: z.number().min(0),
    })
    .refine((weights) => Object.values(weights).some((weight) => weight > 0), {
      message: 'Ao menos um peso precisa ser maior que zero',
    }),
  /** Nota de um componente sem dados. */
  missingComponentScore: score,
  /** Semelhança de cosseno que vale 0 e a que vale 100. */
  similarity: z
    .strictObject({ floor: z.number().min(-1).max(1), ceiling: z.number().min(-1).max(1) })
    .refine(({ floor, ceiling }) => floor < ceiling, { message: 'floor precisa ser menor' }),
  level: z.strictObject({
    /** Nota de uma vaga um nível acima ou abaixo do procurado. */
    adjacentScore: score,
    /** A partir desta distância a vaga sai do feed. */
    exclusionDistance: z.number().int().min(1),
  }),
  salary: z.strictObject({
    hoursPerMonth: z.number().positive(),
    /** Câmbio fixo para reais. Moedas ausentes não são comparadas. */
    ratesToBrl: z.record(z.string().length(3), z.number().positive()),
  }),
  alerts: z.strictObject({
    juniorTitleMinYears: z.number().int().min(1),
    oldPostingDays: z.number().int().min(1),
  }),
});
export type ScoringConfig = z.infer<typeof scoringConfigSchema>;

/** `src/matching/scoring` e `dist/matching/scoring` ficam à mesma distância. */
export const DEFAULT_SCORING_CONFIG_PATH = resolve(__dirname, '../../../config/scoring.json');

export function loadScoringConfig(path = DEFAULT_SCORING_CONFIG_PATH): ScoringConfig {
  const result = scoringConfigSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
  if (result.success) return result.data;

  const problems = result.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Configuração do score inválida (${path}):\n${problems}`);
}
