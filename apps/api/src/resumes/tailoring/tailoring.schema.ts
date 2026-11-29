import { z } from 'zod';

const rationale = z.string().describe('Por que a mudança ajuda, em uma frase');

/**
 * Formato pedido à IA. Só existem campos de texto, habilidades e ordem de
 * projetos: empresa, cargo, datas, formação e certificações não têm por onde mudar.
 */
export const tailoringOutputSchema = z.object({
  summary: z.object({ text: z.string(), rationale }).nullable(),
  skills: z.object({ items: z.array(z.string()), rationale }).nullable(),
  experiences: z.array(z.object({ id: z.string(), highlights: z.array(z.string()), rationale })),
  projects: z.array(
    z.object({
      id: z.string(),
      description: z.string().nullable(),
      highlights: z.array(z.string()),
      rationale,
    }),
  ),
  projectOrder: z.object({ ids: z.array(z.string()), rationale }).nullable(),
});
export type TailoringOutput = z.infer<typeof tailoringOutputSchema>;
