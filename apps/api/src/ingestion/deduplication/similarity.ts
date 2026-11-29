import { fold } from './text-normalization';

const SHINGLE_SIZE = 3;

/** Só as palavras: Markdown, links e pontuação variam entre fontes. */
function words(text: string): string[] {
  const withoutLinks = text.replace(/\]\([^)]*\)/g, ']').replace(/https?:\/\/\S+/g, ' ');
  return fold(withoutLinks).match(/[a-z0-9]+/g) ?? [];
}

/** Sequências de palavras vizinhas, que preservam a ordem do texto. */
function shingles(text: string): Set<string> {
  const tokens = words(text);
  if (tokens.length < SHINGLE_SIZE) return new Set(tokens.length ? [tokens.join(' ')] : []);

  const result = new Set<string>();
  for (let start = 0; start + SHINGLE_SIZE <= tokens.length; start += 1) {
    result.add(tokens.slice(start, start + SHINGLE_SIZE).join(' '));
  }
  return result;
}

/** Índice de Jaccard entre dois textos: 0 (nada em comum) a 1 (iguais). */
export function textSimilarity(a: string, b: string): number {
  const first = shingles(a);
  const second = shingles(b);
  if (!first.size || !second.size) return 0;

  let shared = 0;
  for (const item of first) if (second.has(item)) shared += 1;
  return shared / (first.size + second.size - shared);
}
