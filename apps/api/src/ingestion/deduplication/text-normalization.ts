/** Minúsculas e sem acentos, para comparar textos escritos de formas diferentes. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Grafias diferentes do mesmo termo. Aplicadas sobre o texto já sem acentos. */
const TITLE_VARIANTS: [RegExp, string][] = [
  [/\bfront[\s-]?end\b/g, 'frontend'],
  [/\bback[\s-]?end\b/g, 'backend'],
  [/\bfull[\s-]?stack\b/g, 'fullstack'],
  [/\bpessoa desenvolvedora\b/g, 'desenvolvedor'],
  [/\b(desenvolvedora|developer|dev)\b/g, 'desenvolvedor'],
  [/\bjr\b/g, 'junior'],
  [/\bsr\b/g, 'senior'],
  [/\bpl\b/g, 'pleno'],
];

/**
 * Forma comparável de um título. O nível (júnior, pleno, sênior) é mantido:
 * são vagas diferentes.
 */
export function normalizeTitle(title: string): string {
  let result = fold(title)
    // Marcadores de gênero e de modelo de trabalho não identificam a vaga. O resto
    // entre parênteses fica: "Dev (Java)" e "Dev (Python)" são vagas diferentes.
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((a|o|as|os|remoto|remote|hibrido|presencial|home office|clt|pj)\)/g, ' ')
    .replace(/\/a\b/g, ' ');
  for (const [pattern, replacement] of TITLE_VARIANTS) {
    result = result.replace(pattern, replacement);
  }
  return (
    result
      // "+", "#" e "." fazem parte de nomes como C++, C# e .NET.
      .replace(/[^a-z0-9+#.]+/g, ' ')
      .replace(/\.(?=\s|$)/g, '')
      .trim()
  );
}

const LEGAL_SUFFIXES = /\b(ltda|s\.?a\.?|s\/a|inc|llc|ltd|me|eireli|gmbh|corp)(?=[\s.,]|$)/g;

/** Nome de empresa sem sufixo jurídico, espaços ou pontuação. */
export function normalizeCompany(company: string | null): string | null {
  if (!company) return null;
  const result = fold(company)
    .replace(LEGAL_SUFFIXES, ' ')
    .replace(/[^a-z0-9]+/g, '');
  return result || null;
}
