import type { ResumeContent, SuggestionValue } from '@radar/shared';
import type { ReactNode } from 'react';

import { diffWords, type Segment } from './diff';
import type { TargetKind } from './targets';

const REMOVED = 'rounded-xs bg-danger-soft text-danger line-through';
const ADDED = 'rounded-xs bg-success-soft text-success no-underline';

function Highlighted({ segments, side }: { segments: Segment[]; side: 'before' | 'after' }) {
  const Mark = side === 'before' ? 'del' : 'ins';
  return (
    <p className="text-sm whitespace-pre-wrap">
      {segments.map((segment, index) =>
        segment.changed ? (
          <Mark key={index} className={side === 'before' ? REMOVED : ADDED}>
            {segment.text}
          </Mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </p>
  );
}

function Chips({ items, mark }: { items: string[]; mark: (item: string) => string }) {
  return (
    <ul className="flex flex-wrap gap-1.5 text-sm">
      {items.map((item) => (
        <li key={item} className={`rounded-full border border-line px-2.5 py-0.5 ${mark(item)}`}>
          {item}
        </li>
      ))}
    </ul>
  );
}

function Side({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-2 rounded-lg bg-surface-muted p-3">
      <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h4>
      {children}
    </div>
  );
}

const asText = (value: SuggestionValue | null) =>
  Array.isArray(value) ? value.map((item) => `• ${item}`).join('\n') : (value ?? '');

/** Original e ajustado lado a lado, com o que mudou em destaque. */
export function Comparison({
  content,
  kind,
  original,
  proposed,
}: {
  content: ResumeContent;
  kind: TargetKind;
  original: SuggestionValue | null;
  proposed: SuggestionValue;
}) {
  const before = [original ?? []].flat();
  const after = [proposed].flat();
  let left: ReactNode;
  let right: ReactNode;

  if (kind === 'skills') {
    left = <Chips items={before} mark={(item) => (after.includes(item) ? '' : REMOVED)} />;
    right = <Chips items={after} mark={(item) => (before.includes(item) ? '' : ADDED)} />;
  } else if (kind === 'order') {
    const name = (id: string) => content.projects.find((project) => project.id === id)?.name ?? id;
    const list = (ids: string[], moved: string) => (
      <ol className="list-inside list-decimal text-sm">
        {ids.map((id, index) => (
          <li key={id} className={before[index] === after[index] ? '' : moved}>
            {name(id)}
          </li>
        ))}
      </ol>
    );
    left = list(before, '');
    right = list(after, ADDED);
  } else {
    const [a, b] = diffWords(asText(original), asText(proposed));
    left = a.length ? (
      <Highlighted segments={a} side="before" />
    ) : (
      <p className="text-sm text-muted">Não havia texto.</p>
    );
    right = <Highlighted segments={b} side="after" />;
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Side title="Original">{left}</Side>
      <Side title="Ajustado">{right}</Side>
    </div>
  );
}
