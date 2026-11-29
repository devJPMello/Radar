import { APPLICATION_LIMITS, type ApplicationDetail, closedReasonSchema } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';

import { applicationsApi, resumeApi } from '../../lib/api/endpoints';
import { CLOSED_REASON_LABELS } from '../../lib/labels';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { ErrorNotice } from '../../ui/feedback';
import { Field, TextArea } from '../../ui/Field';
import { SelectField } from '../../ui/SelectField';
import { useToast } from '../../ui/toast-context';
import { type ApplicationFormValues, toFormValues, toUpdate } from './application-form';

export function ApplicationForm({ application }: { application: ApplicationDetail }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const initial = toFormValues(application);
  const [values, setValues] = useState(initial);

  const versions = useQuery({ queryKey: queryKeys.versions, queryFn: resumeApi.listVersions });
  const confirmed = versions.data?.items.filter((version) => version.status === 'CONFIRMED') ?? [];
  // A versão já escolhida continua na lista mesmo que não venha na primeira página.
  const sent = application.resumeVersion;
  const options =
    sent && !confirmed.some((version) => version.id === sent.id) ? [sent, ...confirmed] : confirmed;

  const save = useMutation({
    mutationFn: () => applicationsApi.update(application.id, toUpdate(initial, values)),
    onSuccess: async (updated) => {
      queryClient.setQueryData(queryKeys.application(application.id), updated);
      setValues(toFormValues(updated));
      toast({ message: 'Candidatura salva.' });
      await queryClient.invalidateQueries({ queryKey: queryKeys.applications, exact: true });
    },
  });

  const field = (name: keyof ApplicationFormValues) => ({
    name,
    value: values[name],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  const dirty = Object.keys(toUpdate(initial, values)).length > 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label="Contato do recrutador: nome"
          maxLength={APPLICATION_LIMITS.recruiterName}
          {...field('recruiterName')}
        />
        <Field
          label="Contato do recrutador: e-mail, telefone ou link"
          maxLength={APPLICATION_LIMITS.recruiterContact}
          {...field('recruiterContact')}
        />
        <Field label="Data do envio" type="date" {...field('appliedAt')} />
        <Field label="Próximo passo" type="datetime-local" {...field('nextStepAt')} />
        <SelectField label="Currículo enviado" {...field('resumeVersionId')}>
          <option value="">Não informado</option>
          {options.map((version) => (
            <option key={version.id} value={version.id}>
              Versão {version.version} ({version.kind === 'BASE' ? 'base' : 'ajustada'})
            </option>
          ))}
        </SelectField>
        {application.stage === 'CLOSED' && (
          <SelectField label="Motivo do encerramento" {...field('closedReason')}>
            <option value="">Não informado</option>
            {closedReasonSchema.options.map((reason) => (
              <option key={reason} value={reason}>
                {CLOSED_REASON_LABELS[reason]}
              </option>
            ))}
          </SelectField>
        )}
      </div>
      <TextArea
        label="Anotações"
        rows={6}
        maxLength={APPLICATION_LIMITS.notes}
        {...field('notes')}
      />
      {save.isError && <ErrorNotice error={save.error} />}
      <Button type="submit" disabled={!dirty || save.isPending}>
        Salvar
      </Button>
    </form>
  );
}
