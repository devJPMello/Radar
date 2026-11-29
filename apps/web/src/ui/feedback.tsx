import { type LucideIcon, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';

import { errorMessage } from '../lib/format';
import { Button } from './Button';

export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-12 text-muted">
      <span className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-primary" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-danger/40 bg-danger-soft p-4 text-danger">
      <p className="text-sm">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  icon: Icon = SearchX,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-8 text-center">
      <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary-strong">
        <Icon className="size-6" aria-hidden />
      </span>
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-2 text-sm text-muted">{children}</div>
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface p-5 shadow-card ${className}`}>
      {children}
    </section>
  );
}

/** O formato dos cartões enquanto a lista não chega. */
export function CardSkeletons({ count = 3 }: { count?: number }) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">Carregando…</span>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <div className="flex gap-4">
            <div className="skeleton size-14 rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-4 w-2/3" />
              <div className="skeleton h-3 w-1/3" />
            </div>
          </div>
          <div className="skeleton h-6 w-4/5" />
        </div>
      ))}
    </div>
  );
}

const TONES = {
  neutral: 'bg-surface-muted text-ink-soft',
  good: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  accent: 'bg-primary-soft text-primary-strong',
} as const;

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: keyof typeof TONES;
}) {
  return (
    <span className={`inline-block rounded-lg px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}
