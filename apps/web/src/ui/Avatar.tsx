import { cx } from './cx';

/** `Ana Souza` vira `AS`; um nome só, a primeira letra. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words.at(-1)] : words;
  return (
    picked.map((word) => [...(word ?? '')][0]?.toLocaleUpperCase('pt-BR') ?? '').join('') || '?'
  );
}

/** Fundos com contraste suficiente para texto branco. */
const COLORS = ['#4f46e5', '#1565b0', '#7b3fa8', '#b02a6b', '#a84a0a', '#0f6f73', '#046c4e'];

/** O mesmo nome tem sempre a mesma cor, em qualquer tela. */
function color(name: string): string {
  let sum = 0;
  for (const char of name) sum = (sum * 31 + (char.codePointAt(0) ?? 0)) % 100_003;
  return COLORS[sum % COLORS.length] ?? '#4f46e5';
}

/** Iniciais sobre uma cor. É só enfeite: o nome sempre aparece em texto por perto. */
export function Avatar({
  name,
  square = false,
  className,
}: {
  name: string;
  square?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-flex size-9 shrink-0 items-center justify-center text-xs font-bold text-white select-none',
        square ? 'rounded-xl' : 'rounded-full',
        className,
      )}
      style={{ backgroundColor: color(name) }}
    >
      {initials(name)}
    </span>
  );
}
