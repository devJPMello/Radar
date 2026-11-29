import type { ResumeAnalysisState } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';

import { jobsApi, tailoringApi } from '../../lib/api/endpoints';
import { failureLabel } from '../../lib/labels';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { Card, EmptyState, ErrorNotice, Spinner } from '../../ui/feedback';
import { PageHeader } from '../../ui/PageHeader';
import { AnalysisView, ScoreCard } from './AnalysisView';
import { CoverLetterSection } from './CoverLetterSection';
import { TailoringSection } from './TailoringSection';

const POLL_MS = 2_000;

function Analysis({ jobId, state }: { jobId: string; state: ResumeAnalysisState }) {
  const queryClient = useQueryClient();
  const request = useMutation({
    mutationFn: () => tailoringApi.analyze(jobId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.resumeAnalysis(jobId) }),
  });
  const { analysis, aiAvailable, resumeVersion } = state;

  if (!resumeVersion) {
    return (
      <EmptyState title="Falta o seu currículo base">
        <Link to="/perfil" className="text-primary hover:underline">
          Envie e confirme o currículo no perfil
        </Link>{' '}
        para compará-lo com a vaga.
      </EmptyState>
    );
  }
  if (analysis?.status === 'PENDING') return <Spinner label="Analisando seu currículo…" />;
  if (analysis?.status === 'COMPLETED' && analysis.result && analysis.score !== null) {
    return (
      <>
        <ScoreCard score={analysis.score} version={resumeVersion.version} />
        <AnalysisView result={analysis.result} />
      </>
    );
  }

  return (
    <Card className="space-y-3">
      <p className="text-sm text-ink-soft">
        {analysis
          ? failureLabel(analysis.failureReason, 'A análise falhou.')
          : `Compare a versão ${resumeVersion.version} do seu currículo com o que a vaga pede.`}
      </p>
      {request.isError && <ErrorNotice error={request.error} />}
      <Button disabled={!aiAvailable || request.isPending} onClick={() => request.mutate()}>
        {analysis ? 'Tentar de novo' : 'Analisar meu currículo'}
      </Button>
      {!aiAvailable && (
        <p className="text-xs text-muted">
          Nenhum provedor de IA configurado: novas análises ficam indisponíveis.
        </p>
      )}
    </Card>
  );
}

export function JobResumePage() {
  const { id = '' } = useParams();
  const job = useQuery({ queryKey: queryKeys.job(id), queryFn: () => jobsApi.get(id) });
  const state = useQuery({
    queryKey: queryKeys.resumeAnalysis(id),
    queryFn: () => tailoringApi.analysis(id),
    refetchInterval: (query) =>
      query.state.data?.analysis?.status === 'PENDING' ? POLL_MS : false,
  });
  const analysis = state.data?.analysis;
  const score = analysis?.status === 'COMPLETED' ? analysis.score : null;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title="Seu currículo para esta vaga"
        description={job.data && [job.data.title, job.data.company].filter(Boolean).join(' · ')}
        back={{ to: `/vagas/${id}`, label: 'Voltar à vaga' }}
      />
      {state.isPending && <Spinner />}
      {state.isError && <ErrorNotice error={state.error} onRetry={() => void state.refetch()} />}
      {state.data && (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_26rem]">
          <div className="min-w-0 space-y-4">
            <Analysis jobId={id} state={state.data} />
          </div>
          {state.data.resumeVersion && (
            <div className="min-w-0 space-y-4">
              <TailoringSection jobId={id} score={score} aiAvailable={state.data.aiAvailable} />
              <CoverLetterSection jobId={id} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
