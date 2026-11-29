import { resumeSectionSchema } from '@radar/shared';
import { z } from 'zod';

const evidence = z.object({
  requirement: z.string(),
  evidence: z.string().describe('Trecho copiado literalmente do currículo'),
});

/** Formato pedido à IA. Limites numéricos são aplicados no código. */
export const resumeAnalysisOutputSchema = z.object({
  score: z.number().describe('Inteiro de 0 a 100'),
  met: z.array(evidence),
  weaklyShown: z.array(evidence.extend({ advice: z.string() })),
  missing: z.array(z.string()),
  missingKeywords: z.array(z.string()),
  suggestions: z.array(z.object({ section: resumeSectionSchema, text: z.string() })),
});
export type ResumeAnalysisOutput = z.infer<typeof resumeAnalysisOutputSchema>;
