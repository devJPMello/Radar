import { PARTIAL_DATE_PATTERN } from '@radar/shared';
import { z } from 'zod';

/**
 * Formato pedido à IA. Difere do currículo armazenado: não tem identificadores
 * (gerados pelo servidor) e usa só recursos de JSON Schema aceitos pelos provedores.
 * Todos os campos são obrigatórios; "não informado" é `null` ou lista vazia.
 */
const text = z.string().nullable();
const date = z
  .string()
  .nullable()
  .refine((value) => value === null || PARTIAL_DATE_PATTERN.test(value), {
    message: 'Datas devem estar no formato AAAA ou AAAA-MM',
  })
  .describe('Formato AAAA-MM, ou AAAA se o mês não aparecer. null se não houver data.');
const list = z.array(z.string());

export const extractionSchema = z.object({
  isResume: z.boolean().describe('false se o documento não for um currículo'),
  basics: z.object({
    name: text,
    headline: text,
    email: text,
    phone: text,
    location: text,
    links: z.array(z.object({ label: z.string(), url: z.string() })),
  }),
  summary: text,
  skills: list.describe('Tecnologias e habilidades técnicas citadas em qualquer parte'),
  experiences: z.array(
    z.object({
      company: text,
      role: text,
      location: text,
      startDate: date,
      endDate: date,
      isCurrent: z.boolean(),
      highlights: list,
      technologies: list,
    }),
  ),
  projects: z.array(
    z.object({
      name: text,
      description: text,
      url: text,
      highlights: list,
      technologies: list,
    }),
  ),
  education: z.array(
    z.object({ institution: text, degree: text, field: text, startDate: date, endDate: date }),
  ),
  certifications: z.array(z.object({ name: text, issuer: text, date })),
  languages: z.array(z.object({ name: text, level: text })),
});
export type Extraction = z.infer<typeof extractionSchema>;
