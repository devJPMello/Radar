import type { SeniorityLevel } from '@radar/shared';

import { fold } from '../../ingestion/deduplication/text-normalization';

/** Em ordem crescente: quando o título cita vários níveis, vale o de entrada. */
const PATTERNS: [SeniorityLevel, RegExp][] = [
  ['INTERN', /\b(estagio|estagiari[oa]|intern|internship)\b/],
  ['JUNIOR', /\b(junior|jr|trainee|early career|entry[\s-]level)\b/],
  // "PL/SQL" é uma linguagem, não "pleno".
  ['MID', /\b(pleno|pl(?![\s/-]*sql)|mid|mid[\s-]level|intermediate)\b/],
  [
    'SENIOR',
    /\b(senior|sr|staff|principal|lead|lider|especialista|specialist|head|manager|gerente)\b/,
  ],
];

/**
 * Nível anunciado no título. É determinístico, e não pedido à IA, para o alerta
 * "júnior só no título" não depender de interpretação.
 */
export function levelFromTitle(title: string): SeniorityLevel | null {
  const text = fold(title);
  return PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}
