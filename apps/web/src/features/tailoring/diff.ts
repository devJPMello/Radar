/** Um trecho do texto e se ele existe só nesta versão. */
export interface Segment {
  text: string;
  changed: boolean;
}

/** Palavras e os espaços entre elas, para remontar o texto sem perdas. */
const tokenize = (text: string) => text.split(/(\s+)/).filter(Boolean);
const isSpace = (token: string) => !token.trim();

/** Posições das palavras que os dois textos têm em comum, na mesma ordem. */
function commonWords(a: string[], b: string[]): [Set<number>, Set<number>] {
  const lengths = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lengths[i]![j] =
        a[i] === b[j]
          ? lengths[i + 1]![j + 1]! + 1
          : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
    }
  }

  const inA = new Set<number>();
  const inB = new Set<number>();
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) {
      inA.add(i);
      inB.add(j);
      i += 1;
      j += 1;
    } else if (lengths[i + 1]![j]! >= lengths[i]![j + 1]!) i += 1;
    else j += 1;
  }
  return [inA, inB];
}

function segments(tokens: string[], kept: Set<number>): Segment[] {
  const result: Segment[] = [];
  let word = 0;

  for (const [index, token] of tokens.entries()) {
    let changed: boolean;
    if (isSpace(token)) {
      // Um espaço entre duas palavras alteradas faz parte do mesmo destaque.
      const next = tokens[index + 1];
      changed = Boolean(result.at(-1)?.changed && next && !kept.has(word));
    } else {
      changed = !kept.has(word);
      word += 1;
    }
    const last = result.at(-1);
    if (last && last.changed === changed) last.text += token;
    else result.push({ text: token, changed });
  }
  return result;
}

/** Compara por palavras: o que saiu aparece no original, o que entrou, no ajustado. */
export function diffWords(before: string, after: string): [Segment[], Segment[]] {
  const a = tokenize(before);
  const b = tokenize(after);
  const words = (tokens: string[]) => tokens.filter((token) => !isSpace(token));
  const [inA, inB] = commonWords(words(a), words(b));

  return [segments(a, inA), segments(b, inB)];
}
