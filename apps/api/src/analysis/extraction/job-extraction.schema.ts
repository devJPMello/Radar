import {
  contractTypeSchema,
  salaryPeriodSchema,
  seniorityLevelSchema,
  workModelSchema,
} from '@radar/shared';
import { z } from 'zod';

export const SUMMARY_LINES = 3;

/**
 * Formato pedido à IA. Todos os campos são obrigatórios e "não informado" é
 * `null` ou lista vazia, como exige a saída estruturada estrita.
 * O nível do título não é perguntado: é calculado no código.
 */
export const jobExtractionSchema = z.object({
  realLevel: seniorityLevelSchema
    .nullable()
    .describe('Nível que os requisitos e responsabilidades pedem, não o do título'),
  minYearsExperience: z
    .number()
    .nullable()
    .describe('Menor número de anos de experiência exigido por escrito. null se não disser'),
  stack: z
    .array(z.string())
    .describe('Tecnologias citadas, nomes curtos, sem habilidades pessoais'),
  requiredRequirements: z.array(z.string()),
  niceToHaveRequirements: z.array(z.string()),
  contractType: contractTypeSchema.nullable(),
  workModel: workModelSchema.nullable(),
  salary: z
    .object({
      min: z.number().nullable(),
      max: z.number().nullable(),
      currency: z.string().nullable().describe('Código ISO 4217, como BRL ou USD'),
      period: salaryPeriodSchema.nullable(),
    })
    .nullable()
    .describe('null se o anúncio não informar valores'),
  requiresEnglish: z.boolean().nullable(),
  summaryLines: z
    .array(z.string())
    .refine((lines) => lines.filter((line) => line.trim()).length === SUMMARY_LINES, {
      message: `O resumo precisa ter exatamente ${SUMMARY_LINES} linhas`,
    })
    .describe(`Exatamente ${SUMMARY_LINES} frases curtas em português`),
});
export type JobExtraction = z.infer<typeof jobExtractionSchema>;
