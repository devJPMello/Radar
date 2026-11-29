import { cx } from './cx';

/** A marca: um radar com um alvo encontrado. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={cx('size-9 shrink-0', className)}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="40" height="40" rx="11" fill="#4f46e5" />
      <g fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round">
        <circle cx="20" cy="20" r="12" opacity="0.55" />
        <circle cx="20" cy="20" r="6" opacity="0.8" />
        <path d="M20 20 29 11" />
      </g>
      <circle cx="26.5" cy="24.5" r="2.4" fill="#a7f3d0" />
    </svg>
  );
}
