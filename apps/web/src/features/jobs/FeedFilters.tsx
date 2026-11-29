import {
  contractTypeSchema,
  type FeedQuery,
  seniorityLevelSchema,
  type SourceOption,
  workModelSchema,
} from '@radar/shared';

import { CONTRACT_LABELS, LEVEL_LABELS, WORK_MODEL_LABELS } from '../../lib/labels';
import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';

import { Button } from '../../ui/Button';
import { inputClass } from '../../ui/input-class';
import { FEED_FLAGS, type FeedFilterKey } from './feed-params';
import { SearchInput } from './SearchInput';

interface Props {
  filters: Partial<FeedQuery>;
  sources: SourceOption[];
  hasFilters: boolean;
  onChange: (key: FeedFilterKey, value: string) => void;
  onClear: () => void;
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label={label}
      className={inputClass}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{label}</option>
      {options.map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  );
}

const entries = <T extends string>(
  keys: readonly T[],
  labels: Record<T, string>,
): [string, string][] => keys.map((key) => [key, labels[key]]);

export function FeedFilters({ filters, sources, hasFilters, onChange, onClear }: Props) {
  // Quem chega com filtros no endereço precisa vê-los.
  const [open, setOpen] = useState(hasFilters);
  const chip = (key: FeedFilterKey, label: string) => {
    const active = Boolean(filters[key]);
    return (
      <button
        key={key}
        type="button"
        aria-pressed={active}
        className="cursor-pointer rounded-full border border-line-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary"
        onClick={() => onChange(key, active ? '' : 'true')}
      >
        {label}
      </button>
    );
  };

  return (
    <search
      aria-label="Filtrar o feed"
      className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card"
    >
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <SearchInput value={filters.q ?? ''} onChange={(value) => onChange('q', value)} />
        </div>
        <Button
          variant="secondary"
          className="xl:hidden"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          Filtros
        </Button>
      </div>
      <div className={`space-y-4 ${open ? 'block' : 'hidden'} xl:block`}>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-1">
          <Select
            label="Modelo"
            value={filters.workModel ?? ''}
            options={entries(workModelSchema.options, WORK_MODEL_LABELS)}
            onChange={(value) => onChange('workModel', value)}
          />
          <Select
            label="Nível"
            value={filters.level ?? ''}
            options={entries(seniorityLevelSchema.options, LEVEL_LABELS)}
            onChange={(value) => onChange('level', value)}
          />
          <Select
            label="Regime"
            value={filters.contractType ?? ''}
            options={entries(contractTypeSchema.options, CONTRACT_LABELS)}
            onChange={(value) => onChange('contractType', value)}
          />
          <Select
            label="Fonte"
            value={filters.source ?? ''}
            options={sources.map((source) => [source.key, source.name])}
            onChange={(value) => onChange('source', value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {FEED_FLAGS.map(([key, label]) => chip(key, label))}
          {chip('dismissed', 'Ver descartadas')}
          {hasFilters && (
            <Button variant="ghost" onClick={onClear}>
              Limpar filtros
            </Button>
          )}
        </div>
      </div>
    </search>
  );
}
