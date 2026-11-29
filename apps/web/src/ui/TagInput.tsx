import { uniqueStrings } from '@radar/shared';
import { type KeyboardEvent, useId, useState } from 'react';

import { inputClass } from './input-class';

interface Props {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  hint?: string;
  error?: string;
}

/** Lista de itens curtos: Enter ou vírgula adicionam. */
export function TagInput({ label, value, onChange, hint, error }: Props) {
  const id = useId();
  const [draft, setDraft] = useState('');

  const add = () => {
    const tags = draft
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    if (tags.length) onChange(uniqueStrings([...value, ...tags]));
    setDraft('');
  };

  const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      add();
    } else if (event.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-soft">
        {label}
      </label>
      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <li
              key={tag}
              className="flex items-center gap-1 rounded-full bg-primary-soft py-0.5 pr-1 pl-2.5 text-xs font-medium text-primary-strong"
            >
              {tag}
              <button
                type="button"
                aria-label={`Remover ${tag}`}
                className="rounded-full px-1 hover:bg-primary-soft"
                onClick={() => onChange(value.filter((item) => item !== tag))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        className={inputClass}
        value={draft}
        placeholder="Digite e pressione Enter"
        aria-invalid={Boolean(error)}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKey}
        onBlur={add}
      />
      {(error ?? hint) && (
        <p className={`mt-1 text-xs ${error ? 'text-danger' : 'text-muted'}`}>{error ?? hint}</p>
      )}
    </div>
  );
}
