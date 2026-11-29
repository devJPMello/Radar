export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary shadow-xs hover:bg-primary-strong',
  secondary: 'border border-line-strong bg-surface text-ink-soft hover:bg-surface-muted',
  ghost: 'text-muted hover:bg-surface-muted hover:text-ink',
};

/** Também usado em links que se parecem com botões. */
export const buttonClass = (variant: ButtonVariant = 'primary'): string =>
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 ' +
  'text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ' +
  VARIANTS[variant];
