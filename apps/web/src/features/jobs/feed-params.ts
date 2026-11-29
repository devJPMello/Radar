import { type FeedQuery, feedQuerySchema } from '@radar/shared';

export const PAGE_SIZE = 20;

export type FeedFilterKey = Exclude<keyof FeedQuery, 'page' | 'pageSize'>;

export const FEED_FLAGS = [
  ['withSalary', 'Com salário'],
  ['noEnglish', 'Sem inglês'],
  ['recent', 'Recentes'],
  ['honestLevel', 'Sem "júnior só no título"'],
] as const;

/** Os filtros ficam na URL: dá para recarregar, voltar e compartilhar. */
export function readFeedParams(params: URLSearchParams): Partial<FeedQuery> {
  const filters: Record<string, unknown> = {};
  // Parâmetros inválidos digitados à mão são ignorados um a um.
  for (const [key, value] of params) {
    const field = feedQuerySchema.shape[key as keyof FeedQuery];
    const parsed = field?.safeParse(value);
    if (parsed?.success) filters[key] = parsed.data;
  }
  return { page: 1, ...filters, pageSize: PAGE_SIZE };
}
