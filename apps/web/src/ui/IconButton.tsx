import type { ButtonHTMLAttributes } from 'react';

import { cx } from './cx';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Nome do botão para leitor de tela e dica ao passar. */
  label: string;
}

export function IconButton({ label, className, children, ...props }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg',
        'text-muted transition-colors hover:bg-surface-muted hover:text-ink',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
