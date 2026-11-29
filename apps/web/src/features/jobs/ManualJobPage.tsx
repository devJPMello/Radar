import { type ManualJobInput, manualJobSchema } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { ApiError } from '../../lib/api/client';
import { jobsApi } from '../../lib/api/endpoints';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { PageHeader } from '../../ui/PageHeader';
import { Card, ErrorNotice, Spinner } from '../../ui/feedback';
import { Field, TextArea } from '../../ui/Field';

const POLL_MS = 1_000;

export function ManualJobPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [values, setValues] = useState({ url: '', title: '', company: '', description: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [needsDetails, setNeedsDetails] = useState(false);

  const submit = useMutation({
    mutationFn: jobsApi.submitManual,
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'MANUAL_DETAILS_REQUIRED') {
        setNeedsDetails(true);
      }
    },
  });

  const submissionId = submit.data?.id;
  const status = useQuery({
    queryKey: ['submission', submissionId],
    queryFn: () => jobsApi.getSubmission(submissionId!),
    enabled: submit.data?.status === 'PENDING',
    refetchInterval: (query) => (query.state.data?.status === 'COMPLETED' ? false : POLL_MS),
  });

  const jobId = status.data?.jobId ?? submit.data?.jobId;
  useEffect(() => {
    if (!jobId) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.jobs });
    void navigate(`/vagas/${jobId}`, { replace: true });
  }, [jobId, navigate, queryClient]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    // Campos em branco não são enviados.
    const input = Object.fromEntries(
      Object.entries(values).filter(([, value]) => value.trim()),
    ) as unknown as ManualJobInput;
    const result = manualJobSchema.safeParse(input);
    if (!result.success) {
      setErrors(
        Object.fromEntries(
          result.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      return;
    }
    setErrors({});
    submit.mutate(result.data);
  };

  const field = (name: keyof typeof values) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
  });

  const processing = submit.data?.status === 'PENDING' && !jobId;
  const failure = submit.isError && !needsDetails ? submit.error : status.error;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title="Adicionar vaga"
        description="Cole o link de uma vaga para ela entrar no seu radar."
      />
      <Card>
        {processing ? (
          <Spinner label="Processando a vaga…" />
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Field label="Link da vaga" type="url" placeholder="https://…" {...field('url')} />
            <p className="text-xs text-muted">
              Links já coletados e issues do GitHub são reconhecidos sozinhos. O Radar não lê
              páginas de outros sites, então nesses casos é preciso colar os dados.
            </p>
            {needsDetails && (
              <>
                <p role="status" className="rounded-lg bg-warning-soft p-3 text-sm text-warning">
                  Não foi possível ler este link. Informe o título e a descrição da vaga.
                </p>
                <Field label="Título" {...field('title')} />
                <Field label="Empresa (opcional)" {...field('company')} />
                <TextArea label="Descrição" rows={10} {...field('description')} />
              </>
            )}
            {failure && <ErrorNotice error={failure} />}
            <Button type="submit" disabled={submit.isPending}>
              Adicionar
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
