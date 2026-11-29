import type { Violation } from '@radar/shared';

import { uniqueViolations } from '../integrity/check-text';
import type { Verifier } from '../integrity/verify-resume';

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/**
 * Remove as frases que afirmam algo ausente do currículo. Citar o nome da vaga e
 * da empresa é permitido: eles são trocados por palavras neutras só na conferência.
 */
export function filterLetter(
  verifier: Verifier,
  paragraphs: string[],
  job: { title: string; company: string | null },
): { content: string; violations: Violation[] } {
  const mentions: [string | null, string][] = [
    [job.title, 'vaga'],
    [job.company, 'empresa'],
  ];
  const neutralize = (sentence: string) =>
    mentions.reduce(
      (text, [name, word]) => (name ? text.replace(new RegExp(escape(name), 'gi'), word) : text),
      sentence,
    );

  const violations: Violation[] = [];
  const kept = paragraphs.map((paragraph) =>
    paragraph
      .split('\n')
      .map((line) =>
        line
          .split(/(?<=[.!?])\s+/)
          .filter((sentence) => {
            const found = verifier.text(neutralize(sentence));
            violations.push(...found);
            return found.length === 0;
          })
          .join(' ')
          .trim(),
      )
      .filter(Boolean)
      .join('\n'),
  );

  return {
    content: kept.filter(Boolean).join('\n\n'),
    violations: uniqueViolations(violations),
  };
}
