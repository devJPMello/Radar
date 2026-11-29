import { z } from 'zod';

/** Remove repetições ignorando maiúsculas, mantendo a primeira grafia. */
export function uniqueStrings(values: string[]): string[] {
  const seen = new Map<string, string>();
  for (const value of values) {
    const key = value.toLocaleLowerCase('pt-BR');
    if (!seen.has(key)) seen.set(key, value);
  }
  return [...seen.values()];
}

/** Texto livre: vazio apaga o campo. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullable();
