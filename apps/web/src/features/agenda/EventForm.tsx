import {
  AGENDA_LIMITS,
  type AgendaEvent,
  agendaEventInputSchema,
  type AgendaEventKind,
  agendaEventKindSchema,
  type ApplicationCard,
} from '@radar/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';

import { agendaApi } from '../../lib/api/endpoints';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { Card, ErrorNotice } from '../../ui/feedback';
import { Field, TextArea } from '../../ui/Field';
import { SelectField } from '../../ui/SelectField';
import { useToast } from '../../ui/toast-context';
import { KIND_LABELS } from './kinds';

interface Props {
  /** Ausente em um compromisso novo. */
  event?: AgendaEvent;
  day: string;
  /** Candidatura já escolhida, quando se chega pela tela dela. */
  applicationId?: string;
  applications: ApplicationCard[];
  onSaved: (day: string) => void;
  onCancel: () => void;
}

export function EventForm({ event, day, applicationId, applications, onSaved, onCancel }: Props) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [values, setValues] = useState({
    title: event?.title ?? '',
    kind: event?.kind ?? ((applicationId ? 'INTERVIEW' : 'MEETING') as AgendaEventKind),
    date: event?.date ?? day,
    startTime: event?.startTime ?? '',
    endTime: event?.endTime ?? '',
    location: event?.location ?? '',
    notes: event?.notes ?? '',
    applicationId: event?.application?.id ?? applicationId ?? '',
  });

  const save = useMutation({
    mutationFn: (input: ReturnType<typeof agendaEventInputSchema.parse>) =>
      event ? agendaApi.update(event.id, input) : agendaApi.create(input),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.agenda });
      toast({ message: event ? 'Compromisso atualizado.' : 'Compromisso marcado.' });
      onSaved(saved.date);
    },
  });

  const handleSubmit = (submitted: FormEvent) => {
    submitted.preventDefault();
    const result = agendaEventInputSchema.safeParse({
      ...values,
      startTime: values.startTime || null,
      endTime: values.endTime || null,
      applicationId: values.applicationId || null,
    });
    if (!result.success) {
      setErrors(
        Object.fromEntries(
          result.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      return;
    }
    setErrors({});
    save.mutate(result.data);
  };

  const field = (name: keyof typeof values) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (changed: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: changed.target.value })),
  });
  const select = (name: 'kind' | 'applicationId') => {
    const { error: _error, ...props } = field(name);
    return props;
  };

  return (
    <Card>
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <h2 className="text-lg font-semibold">
          {event ? 'Editar compromisso' : 'Novo compromisso'}
        </h2>
        <Field label="Título" maxLength={AGENDA_LIMITS.title} autoFocus {...field('title')} />
        <SelectField label="Tipo" {...select('kind')}>
          {agendaEventKindSchema.options.map((kind) => (
            <option key={kind} value={kind}>
              {KIND_LABELS[kind]}
            </option>
          ))}
        </SelectField>
        <Field label="Data" type="date" {...field('date')} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Início" type="time" {...field('startTime')} />
          <Field label="Término" type="time" {...field('endTime')} />
        </div>
        <p className="text-xs text-muted">Sem horário, o compromisso vale o dia todo.</p>
        <Field
          label="Local ou link (opcional)"
          maxLength={AGENDA_LIMITS.location}
          {...field('location')}
        />
        {applications.length > 0 && (
          <SelectField label="Candidatura (opcional)" {...select('applicationId')}>
            <option value="">Nenhuma</option>
            {applications.map(({ id, job }) => (
              <option key={id} value={id}>
                {[job.title, job.company].filter(Boolean).join(' · ')}
              </option>
            ))}
          </SelectField>
        )}
        <TextArea
          label="Anotações (opcional)"
          rows={3}
          maxLength={AGENDA_LIMITS.notes}
          {...field('notes')}
        />
        {save.isError && <ErrorNotice error={save.error} />}
        <div className="flex gap-2">
          <Button type="submit" disabled={save.isPending}>
            Salvar compromisso
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}
