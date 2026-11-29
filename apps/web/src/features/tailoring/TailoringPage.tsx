import type { Tailoring } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';

import { tailoringApi } from '../../lib/api/endpoints';
import { failureLabel } from '../../lib/labels';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { PageHeader } from '../../ui/PageHeader';
import { buttonClass } from '../../ui/button-class';
import { Card, ErrorNotice, Spinner } from '../../ui/feedback';
import { DownloadPdfButton } from '../resume/DownloadPdfButton';
import { ScoreChange } from './ScoreChange';
import { SuggestionCard } from './SuggestionCard';

const POLL_MS = 2_000;

/** Há algo sendo processado: as sugestões ou a nova nota. */
const isWaiting = (tailoring: Tailoring | undefined) =>
  tailoring?.status === 'PENDING' || tailoring?.afterStatus === 'PENDING';

function Saved({ tailoring }: { tailoring: Tailoring }) {
  const version = tailoring.resultVersion!;

  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-semibold">Versão {version.version} salva</h2>
      <ScoreChange tailoring={tailoring} />
      <div className="flex flex-wrap items-start gap-2">
        <DownloadPdfButton versionId={version.id} version={version.version} />
        {tailoring.applicationId && (
          <Link
            to={`/candidaturas/${tailoring.applicationId}`}
            className={buttonClass('secondary')}
          >
            Abrir no quadro
          </Link>
        )}
      </div>
    </Card>
  );
}

function SaveBar({ tailoring }: { tailoring: Tailoring }) {
  const queryClient = useQueryClient();
  const accepted = tailoring.suggestions.filter((s) => s.decision === 'ACCEPTED').length;
  const save = useMutation({
    mutationFn: () => tailoringApi.save(tailoring.id),
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKeys.tailoring(tailoring.id), saved);
      await Promise.all(
        [
          queryKeys.tailorings(tailoring.job.id),
          queryKeys.versions,
          queryKeys.applications,
          queryKeys.job(tailoring.job.id),
          queryKeys.feed,
          queryKeys.insights,
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
      window.scrollTo({ top: 0 });
    },
  });

  return (
    <div className="sticky bottom-0 space-y-2 border-t border-line bg-bg py-3">
      {save.isError && <ErrorNotice error={save.error} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm">
          {accepted === 1 ? '1 sugestão aceita' : `${accepted} sugestões aceitas`} de{' '}
          {tailoring.suggestions.length}. As sem decisão ficam de fora.
        </p>
        <Button disabled={!accepted || save.isPending} onClick={() => save.mutate()}>
          Salvar versão ajustada
        </Button>
      </div>
    </div>
  );
}

function Retry({ tailoring }: { tailoring: Tailoring }) {
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: () => tailoringApi.create(tailoring.job.id),
    onSuccess: (next) => void navigate(`/ajustes/${next.id}`, { replace: true }),
  });

  return (
    <Card className="space-y-3">
      <p className="text-sm text-warning">
        {failureLabel(tailoring.failureReason, 'O ajuste não foi concluído.')}
      </p>
      {create.isError && <ErrorNotice error={create.error} />}
      <Button disabled={create.isPending} onClick={() => create.mutate()}>
        Tentar de novo
      </Button>
    </Card>
  );
}

function Detail({ tailoring }: { tailoring: Tailoring }) {
  const { status, suggestions, gaps } = tailoring;
  const editable = status === 'READY';

  return (
    <>
      {tailoring.isOutdated && (
        <p role="status" className="rounded-lg bg-warning-soft p-3 text-sm text-warning">
          O texto da vaga mudou depois deste ajuste.
        </p>
      )}
      {status === 'PENDING' && <Spinner label="Escrevendo sugestões…" />}
      {status === 'FAILED' && <Retry tailoring={tailoring} />}
      {status === 'SAVED' && <Saved tailoring={tailoring} />}
      {editable && (
        <p className="text-sm text-muted">
          Compare a versão {tailoring.baseVersion.version} com as sugestões e decida uma a uma. Cada
          texto, inclusive o que você editar, é conferido contra o currículo base.
        </p>
      )}
      {gaps.length > 0 && (
        <Card className="space-y-1">
          <h2 className="font-semibold">Lacunas</h2>
          <p className="text-sm text-muted">Ficam fora do currículo: {gaps.join(', ')}.</p>
        </Card>
      )}
      {editable && !suggestions.length && (
        <p className="text-sm text-muted">A IA não encontrou o que mudar.</p>
      )}
      {suggestions.map((suggestion) => (
        <SuggestionCard
          key={suggestion.id}
          tailoringId={tailoring.id}
          content={tailoring.baseContent}
          suggestion={suggestion}
          editable={editable}
        />
      ))}
      {editable && suggestions.length > 0 && <SaveBar tailoring={tailoring} />}
    </>
  );
}

export function TailoringPage() {
  const { id = '' } = useParams();
  const tailoring = useQuery({
    queryKey: queryKeys.tailoring(id),
    queryFn: () => tailoringApi.get(id),
    refetchInterval: (query) => (isWaiting(query.state.data) ? POLL_MS : false),
  });
  const job = tailoring.data?.job;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title="Currículo ajustado"
        description={job && [job.title, job.company].filter(Boolean).join(' · ')}
        back={job && { to: `/vagas/${job.id}/curriculo`, label: 'Voltar à análise' }}
      />
      {tailoring.isPending && <Spinner />}
      {tailoring.isError && (
        <ErrorNotice error={tailoring.error} onRetry={() => void tailoring.refetch()} />
      )}
      {tailoring.data && <Detail tailoring={tailoring.data} />}
    </div>
  );
}
