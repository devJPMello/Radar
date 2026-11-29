import { type ResumeAnalysisResult, type ResumeContent, uniqueStrings } from '@radar/shared';

import { fold } from '../../ingestion/deduplication/text-normalization';
import { createDetector, techKey } from '../integrity/check-text';
import { resumeEvidence } from '../integrity/evidence';
import type { ResumeAnalysisOutput } from './resume-analysis.schema';

const MAX_ITEMS = 30;

/** Para comparar trechos: sem acentos, aspas, pontuação nas pontas ou espaços repetidos. */
const comparable = (text: string) =>
  fold(text)
    .replace(/["“”'‘’]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:…-]+|[\s.,;:…-]+$/g, '');

const clean = (items: string[]) =>
  uniqueStrings(items.map((item) => item.trim()).filter(Boolean)).slice(0, MAX_ITEMS);

/**
 * Confere a resposta da IA contra o próprio currículo: um trecho citado como prova
 * precisa existir, e uma palavra-chave só falta se de fato não estiver no texto.
 */
export function toAnalysisResult(
  output: ResumeAnalysisOutput,
  resume: ResumeContent,
): { score: number; result: ResumeAnalysisResult } {
  const { text, technologies } = resumeEvidence(resume);
  const haystack = comparable(text);
  const inResume = new Set([
    ...technologies.map(techKey),
    ...createDetector()
      .technologies(text)
      .map((mention) => mention.key),
  ]);

  const withProof = <T extends { requirement: string; evidence: string }>(items: T[]) =>
    items
      .filter((item) => item.requirement.trim())
      .slice(0, MAX_ITEMS)
      .map((item) => {
        const needle = comparable(item.evidence);
        return { ...item, verified: needle.length > 1 && haystack.includes(needle) };
      });

  const appears = (keyword: string) =>
    inResume.has(techKey(keyword)) ||
    new RegExp(
      `(?<![a-z0-9])${comparable(keyword).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`,
    ).test(haystack);

  return {
    score: Math.round(Math.min(100, Math.max(0, output.score))),
    result: {
      met: withProof(output.met),
      weaklyShown: withProof(output.weaklyShown),
      missing: clean(output.missing),
      missingKeywords: clean(output.missingKeywords).filter((keyword) => !appears(keyword)),
      suggestions: output.suggestions.filter((item) => item.text.trim()).slice(0, MAX_ITEMS),
    },
  };
}
