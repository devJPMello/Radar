import {
  contractTypeSchema,
  type Preferences,
  preferencesSchema,
  targetLevelSchema,
  workModelSchema,
} from '@radar/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';

import { profileApi } from '../../lib/api/endpoints';
import { CONTRACT_LABELS, LEVEL_LABELS, WORK_MODEL_LABELS } from '../../lib/labels';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { ErrorNotice } from '../../ui/feedback';
import { Field } from '../../ui/Field';
import { TagInput } from '../../ui/TagInput';

const EMPTY: Preferences = {
  stack: [],
  levels: [],
  workModels: [],
  contractTypes: [],
  acceptsEnglish: false,
  minSalary: null,
};

const MAX_SUGGESTIONS = 12;
/** O recálculo das notas roda em fila, logo depois de salvar. */
const RECOMPUTE_DELAY_MS = 2_000;

interface GroupProps<T extends string> {
  legend: string;
  options: readonly T[];
  labels: Record<T, string>;
  selected: T[];
  onChange: (selected: T[]) => void;
}

function CheckboxGroup<T extends string>({
  legend,
  options,
  labels,
  selected,
  onChange,
}: GroupProps<T>) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-ink-soft">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm has-checked:border-primary has-checked:bg-primary-soft"
          >
            <input
              type="checkbox"
              className="accent-primary"
              checked={selected.includes(option)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...selected, option]
                    : selected.filter((item) => item !== option),
                )
              }
            />
            {labels[option]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface Props {
  initial: Preferences | null;
  /** Tecnologias do currículo, oferecidas com um clique. */
  suggestions?: string[];
  submitLabel: string;
  onSaved: () => void;
}

export function PreferencesForm({ initial, suggestions = [], submitLabel, onSaved }: Props) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState(initial ?? EMPTY);
  const [salary, setSalary] = useState(initial?.minSalary?.toString() ?? '');
  const [error, setError] = useState<string>();

  const save = useMutation({
    mutationFn: profileApi.savePreferences,
    onSuccess: async (profile) => {
      queryClient.setQueryData(queryKeys.profile, profile);
      await queryClient.invalidateQueries({ queryKey: queryKeys.feed });
      setTimeout(
        () => void queryClient.invalidateQueries({ queryKey: queryKeys.feed }),
        RECOMPUTE_DELAY_MS,
      );
      onSaved();
    },
  });

  const set = <K extends keyof Preferences>(key: K, value: Preferences[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const result = preferencesSchema.safeParse({
      ...values,
      minSalary: salary.trim() ? Number(salary) : null,
    });
    if (!result.success) {
      setError('Confira o salário: use um número inteiro em reais.');
      return;
    }
    setError(undefined);
    save.mutate(result.data);
  };

  const pending = suggestions
    .filter((skill) => !values.stack.some((own) => own.toLowerCase() === skill.toLowerCase()))
    .slice(0, MAX_SUGGESTIONS);

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <p className="text-sm text-muted">
        O que ficar em branco não filtra nada. Vagas que contrariam suas escolhas saem do feed.
      </p>
      <div>
        <TagInput
          label="Tecnologias de interesse"
          value={values.stack}
          onChange={(stack) => set('stack', stack)}
        />
        {pending.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted">Do seu currículo:</span>
            {pending.map((skill) => (
              <button
                key={skill}
                type="button"
                className="rounded-full border border-dashed border-line-strong px-2.5 py-0.5 text-xs hover:border-primary"
                onClick={() => set('stack', [...values.stack, skill])}
              >
                + {skill}
              </button>
            ))}
          </div>
        )}
      </div>
      <CheckboxGroup
        legend="Nível"
        options={targetLevelSchema.options}
        labels={LEVEL_LABELS}
        selected={values.levels}
        onChange={(levels) => set('levels', levels)}
      />
      <CheckboxGroup
        legend="Modelo de trabalho"
        options={workModelSchema.options}
        labels={WORK_MODEL_LABELS}
        selected={values.workModels}
        onChange={(workModels) => set('workModels', workModels)}
      />
      <CheckboxGroup
        legend="Regime"
        options={contractTypeSchema.options}
        labels={CONTRACT_LABELS}
        selected={values.contractTypes}
        onChange={(contractTypes) => set('contractTypes', contractTypes)}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={values.acceptsEnglish}
          onChange={(event) => set('acceptsEnglish', event.target.checked)}
        />
        Aceito vagas que exigem inglês
      </label>
      <Field
        label="Salário mínimo mensal (R$)"
        type="number"
        min={0}
        step={100}
        inputMode="numeric"
        value={salary}
        error={error}
        className="max-w-xs"
        onChange={(event) => setSalary(event.target.value)}
      />
      {save.isError && <ErrorNotice error={save.error} />}
      <Button type="submit" disabled={save.isPending}>
        {submitLabel}
      </Button>
    </form>
  );
}
