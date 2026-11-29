import type { Violation, ViolationKind } from '@radar/shared';

import { canonicalSkill } from '../../matching/scoring/skills';
import { CASE_SENSITIVE_TECHNOLOGIES, CLAIMS, GENERIC_NAMES, TECHNOLOGIES } from './lexicon';

/** O que um texto novo pode citar. */
export interface Evidence {
  /** Todo o texto do currículo que serve de prova. */
  text: string;
  /** Tecnologias declaradas em listas. */
  technologies: string[];
}

export interface Vocabulary {
  technologies: Set<string>;
  words: Set<string>;
  numbers: Set<string>;
  /** Texto sem acentos e em minúsculas, para procurar expressões. */
  text: string;
}

interface Term {
  key: string;
  pattern: RegExp;
  caseSensitive: boolean;
}

interface Mention {
  key: string;
  /** Como foi escrito. */
  surface: string;
}

export interface Detector {
  technologies(text: string): Mention[];
}

/** Quem cita a tecnologia da esquerda também cita a da direita, literalmente. */
const CONTAINS: Record<string, string> = {
  dockercompose: 'docker',
  springboot: 'spring',
  'asp.net': '.net',
  githubactions: 'github',
  gitlabci: 'gitlab',
  postgresql: 'sql',
  mysql: 'sql',
  mariadb: 'sql',
  sqlite: 'sql',
  sqlserver: 'sql',
};

const GROUPS = [...TECHNOLOGIES, ...CASE_SENSITIVE_TECHNOLOGIES];

/** Grafia comparável de cada nome conhecido para a chave do seu grupo. */
const KEY_BY_SPELLING = new Map<string, string>();
for (const group of GROUPS) {
  const first = canonicalSkill(group[0]!);
  const key = KEY_BY_SPELLING.get(first) ?? first;
  for (const spelling of group) KEY_BY_SPELLING.set(canonicalSkill(spelling), key);
}

/** "Node.js", "node JS" e "Node" são a mesma tecnologia. */
export function techKey(name: string): string {
  const canonical = canonicalSkill(name);
  return KEY_BY_SPELLING.get(canonical) ?? canonical;
}

/**
 * Sem acentos e com separadores uniformes, mantendo o tamanho do texto: as posições
 * encontradas aqui valem no original.
 */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[-_\t]/g, ' ');
}

function lower(text: string): string {
  return plain(text.normalize('NFC')).toLowerCase();
}

const escape = (term: string) => term.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** O nome inteiro: "js" não casa dentro de "node.js", nem "java" dentro de "javascript". */
function termPattern(term: string): RegExp {
  return new RegExp(
    `(?<![A-Za-z0-9+#]|[A-Za-z0-9]\\.)${escape(term)}(?![A-Za-z0-9+#]|\\.[A-Za-z0-9])`,
    'g',
  );
}

function toTerm(spelling: string, caseSensitive: boolean): Term {
  const normalized = caseSensitive ? plain(spelling) : lower(spelling);
  return { key: techKey(spelling), pattern: termPattern(normalized), caseSensitive };
}

const LEXICON_TERMS: [string, boolean][] = [
  ...TECHNOLOGIES.flat().map((spelling): [string, boolean] => [spelling, false]),
  ...CASE_SENSITIVE_TECHNOLOGIES.flat().map((spelling): [string, boolean] => [spelling, true]),
];

const AMBIGUOUS = new Set(CASE_SENSITIVE_TECHNOLOGIES.flat().map((name) => name.toLowerCase()));

/** @param jobTerms Tecnologias pedidas pela vaga, o que a IA mais tenderia a inventar. */
export function createDetector(jobTerms: string[] = []): Detector {
  const known = new Set(LEXICON_TERMS.map(([spelling]) => spelling.toLowerCase()));
  const extra = jobTerms
    .map((term) => term.trim())
    .filter((term) => {
      const key = term.toLowerCase();
      return term.length > 1 && !known.has(key) && !AMBIGUOUS.has(key) && !GENERIC_NAMES.has(key);
    });

  // Os nomes longos primeiro: "Spring Boot" não conta também como "Spring".
  const terms = [...LEXICON_TERMS, ...extra.map((spelling): [string, boolean] => [spelling, false])]
    .sort(([a], [b]) => b.length - a.length)
    .map(([spelling, caseSensitive]) => toTerm(spelling, caseSensitive));

  return {
    technologies(text) {
      const original = text.normalize('NFC');
      const cased = plain(original);
      const folded = cased.toLowerCase();
      const taken: [number, number][] = [];
      const mentions: (Mention & { start: number })[] = [];

      for (const term of terms) {
        for (const match of (term.caseSensitive ? cased : folded).matchAll(term.pattern)) {
          const start = match.index;
          const end = start + match[0].length;
          if (taken.some(([from, to]) => start < to && end > from)) continue;
          taken.push([start, end]);
          mentions.push({ key: term.key, surface: original.slice(start, end), start });
        }
      }
      // Na ordem em que aparecem, que é como a pessoa lê.
      return mentions.sort((a, b) => a.start - b.start);
    },
  };
}

const NUMBER = /(?<![a-z0-9]|\d[.,])\d+(?:[.,]\d+)*(?:\s?%|x|k|h)?(?![a-z0-9])/g;

/** Quantidades por extenso. "um/uma" fica de fora por ser artigo. */
const COUNTED =
  /\b(dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte|trinta|cem|dezenas de|centenas de|two|three|four|five|six|seven|eight|nine|ten)\s+(anos?|meses|semanas|pessoas|devs?|desenvolvedores|clientes|usuarios|projetos|equipes|times|sistemas|apis|years?|months?|users|people)\b/g;

const numbersIn = (folded: string) =>
  [...folded.matchAll(NUMBER)].map(([value]) => value.replace(/\s/g, ''));

const TOKEN = /\.?[\p{L}\p{N}](?:[\p{L}\p{N}+#./'’-]*[\p{L}\p{N}+#])?/gu;

const wordsIn = (text: string): string[] =>
  (text.match(TOKEN) ?? []).flatMap((token) => [token, ...token.split(/[/-]/)]);

const foldWord = (word: string) => lower(word).replace(/ /g, '-');

export function buildVocabulary(evidence: Evidence, detector: Detector): Vocabulary {
  const text = lower(evidence.text);
  const keys = [
    ...evidence.technologies.map(techKey),
    ...detector.technologies(evidence.text).map((mention) => mention.key),
  ];

  return {
    technologies: new Set(keys.flatMap((key) => [key, CONTAINS[key] ?? key])),
    words: new Set(
      [...wordsIn(evidence.text), ...evidence.technologies.flatMap(wordsIn)].map(foldWord),
    ),
    numbers: new Set(numbersIn(text)),
    text,
  };
}

const NUMBER_TOKEN = /^\d+(?:[.,]\d+)*(?:%|x|k|h|º|ª)?$/i;

/** Parece nome de algo: empresa, produto, sigla, certificação. */
function looksLikeName(word: string, startsSentence: boolean): boolean {
  if (!/\p{L}/u.test(word) || NUMBER_TOKEN.test(word)) return false;
  return (
    (!startsSentence && /^\p{Lu}/u.test(word)) ||
    /.\p{Lu}/u.test(word) ||
    /\p{N}|[+#]|\p{L}\.\p{L}/u.test(word)
  );
}

function unknownNames(text: string, vocabulary: Vocabulary, covered: Set<string>): string[] {
  const isKnown = (word: string) => {
    const folded = foldWord(word);
    return (
      covered.has(folded) ||
      vocabulary.words.has(folded) ||
      vocabulary.words.has(folded.replace(/s$/, '')) ||
      GENERIC_NAMES.has(folded) ||
      vocabulary.technologies.has(techKey(word))
    );
  };

  return text.split(/(?<=[.!?])\s+|\n+|•/).flatMap((sentence) =>
    (sentence.match(TOKEN) ?? []).flatMap((token, index) => {
      if (isKnown(token)) return [];
      return token
        .split(/[/-]/)
        .filter((part, i) => looksLikeName(part, index === 0 && i === 0) && !isKnown(part));
    }),
  );
}

/** Aponta o que o texto cita e o currículo não sustenta. */
export function checkText(text: string, vocabulary: Vocabulary, detector: Detector): Violation[] {
  const original = text.normalize('NFC');
  const folded = lower(original);
  const found: Violation[] = [];
  const add = (kind: ViolationKind, value: string) => found.push({ kind, value });
  /** Palavras já avaliadas como tecnologia ou afirmação. */
  const covered = new Set<string>();
  const cover = (surface: string) => {
    for (const word of wordsIn(surface)) covered.add(foldWord(word));
  };

  for (const { key, surface } of detector.technologies(original)) {
    cover(surface);
    if (!vocabulary.technologies.has(key)) add('TECHNOLOGY', surface);
  }

  for (const [kind, claims] of CLAIMS) {
    for (const claim of claims) {
      const pattern = new RegExp(`(?<![a-z0-9])${claim}(?![a-z0-9])`);
      const match = pattern.exec(folded);
      if (!match) continue;
      const surface = original.slice(match.index, match.index + match[0].length);
      cover(surface);
      if (!pattern.test(vocabulary.text)) add(kind, surface);
    }
  }

  for (const value of numbersIn(folded)) {
    if (!vocabulary.numbers.has(value)) add('NUMBER', value);
  }
  for (const match of folded.matchAll(COUNTED)) {
    if (!vocabulary.text.includes(match[0])) {
      add('NUMBER', original.slice(match.index, match.index + match[0].length));
    }
  }

  for (const name of unknownNames(original, vocabulary, covered)) add('NAME', name);

  return uniqueViolations(found);
}

export function uniqueViolations(violations: Violation[]): Violation[] {
  const seen = new Map<string, Violation>();
  for (const violation of violations) {
    const id = `${violation.kind}:${lower(violation.value)}`;
    if (!seen.has(id)) seen.set(id, violation);
  }
  return [...seen.values()];
}
