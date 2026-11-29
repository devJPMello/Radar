import { fold } from '../../ingestion/deduplication/text-normalization';

export interface ParsedTitle {
  title: string;
  company: string | null;
  location: string | null;
}

/** Palavras que indicam cargo, nível ou modelo de trabalho, não uma empresa. */
const NOT_A_COMPANY = new Set(
  (
    'remoto remote hibrido presencial home office pleno junior jr senior sr estagio pj clt vaga ' +
    'back front end backend frontend full stack fullstack developer desenvolvedor desenvolvedora ' +
    'dev engineer engenheiro area time equipe lead mid especialista'
  ).split(' '),
);

/** Tecnologias e lugares comuns no último trecho de títulos separados por traço. */
const NOT_A_SUFFIX_COMPANY = new Set(
  (
    'react node nodejs node.js java javascript typescript python php ruby go golang kotlin swift ' +
    'angular vue .net net aws azure sql ia ai dados data devops qa mobile web ' +
    'brasil brazil latam usa europa sao paulo rio de janeiro belo horizonte ' +
    'ac al ap am ba ce df es go ma mt ms mg pa pb pr pe pi rj rn rs ro rr sc sp se to'
  ).split(' '),
);

const MAX_SUFFIX_LENGTH = 40;
const MAX_SUFFIX_WORDS = 4;

const wordsOf = (text: string) => fold(text).match(/[a-z0-9.]+/g) ?? [];

/** Remove emojis e pontuação solta do final do nome. */
const cleanCompany = (name: string) => name.replace(/[^\p{L}\p{N}.)!&]+$/u, '').trim();

function afterPreposition(text: string): [string, string] | null {
  // "Cargo na Empresa", "Cargo no Banco X", "Cargo @ Empresa".
  const match =
    text.match(/^(.*\S)\s+(?:[Nn][ao]|@)\s+@?([\p{Lu}\p{N}].*)$/u) ??
    text.match(/^(.*\S)\s*@\s*([\p{L}\p{N}].*)$/u);
  if (!match) return null;

  const [, title = '', rest = ''] = match;
  const company = cleanCompany(rest);
  const valid = company && !wordsOf(company).some((word) => NOT_A_COMPANY.has(word));
  return valid ? [title, company] : null;
}

function afterDash(text: string): [string, string] | null {
  const parts = text.split(/\s+[-–—|]\s+/);
  if (parts.length < 2) return null;

  const company = cleanCompany(parts.at(-1)!);
  const words = wordsOf(company);
  const valid =
    words.length > 0 &&
    words.length <= MAX_SUFFIX_WORDS &&
    company.length <= MAX_SUFFIX_LENGTH &&
    !/[,()/+]/.test(company) &&
    !words.some((word) => NOT_A_COMPANY.has(word)) &&
    // "Java" ou "São Paulo" não são empresas, mas "Acme AI" pode ser.
    !words.every((word) => NOT_A_SUFFIX_COMPANY.has(word));

  return valid ? [parts.slice(0, -1).join(' - '), company] : null;
}

/**
 * Interpreta títulos como "[Remoto] Dev Front-end Júnior na Empresa".
 * Na dúvida, a empresa fica nula: errar o nome atrapalha mais que não tê-lo.
 */
export function parseTitle(rawTitle: string): ParsedTitle {
  const markers: string[] = [];
  let rest = rawTitle.trim();
  for (let match; (match = rest.match(/^\[([^\]]*)\]\s*/)); rest = rest.slice(match[0].length)) {
    const marker = match[1]?.trim();
    if (marker) markers.push(marker);
  }

  const split = rest ? (afterPreposition(rest) ?? afterDash(rest)) : null;
  return {
    title: split?.[0].trim() || rest || rawTitle.trim(),
    company: split?.[1] ?? null,
    location: markers.join(' / ') || null,
  };
}
