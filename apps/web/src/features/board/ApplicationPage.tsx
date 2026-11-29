import { type ApplicationDetail, applicationStageSchema } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';

import { applicationsApi } from '../../lib/api/endpoints';
import { errorMessage, formatDateTime } from '../../lib/format';
import { STAGE_LABELS } from '../../lib/labels';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { BackLink } from '../../ui/PageHeader';
import { buttonClass } from '../../ui/button-class';
import { Card, ErrorNotice, Spinner } from '../../ui/feedback';
import { SelectField } from '../../ui/SelectField';
import { useToast } from '../../ui/toast-context';
import { ApplicationForm } from './ApplicationForm';
import { STAGES } from './board-moves';

/** Mudanças de etapa, follow-up e remoção, atualizando as telas abertas. */
function useApplicationActions(id: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const refresh = () =>
    Promise.all(
      [queryKeys.applications, queryKeys.feed, queryKeys.jobs, queryKeys.insights].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  const onError = (error: Error) => toast({ message: errorMessage(error) });

  return {
    move: useMutation({
      // Além do fim da coluna: a API coloca o cartão por último.
      mutationFn: (stage: ApplicationDetail['stage']) =>
        applicationsApi.move(id, { stage, position: Number.MAX_SAFE_INTEGER }),
      onSuccess: refresh,
      onError,
    }),
    followUp: useMutation({
      mutationFn: () => applicationsApi.followUp(id),
      onSuccess: async () => {
        toast({ message: 'Follow-up registrado.' });
        await refresh();
      },
      onError,
    }),
    remove: useMutation({
      mutationFn: () => applicationsApi.remove(id),
      onSuccess: async () => {
        queryClient.removeQueries({ queryKey: queryKeys.application(id) });
        toast({ message: 'Candidatura removida.' });
        void navigate('/candidaturas', { replace: true });
        await refresh();
      },
      onError,
    }),
  };
}

function History({ events }: { events: ApplicationDetail['events'] }) {
  return (
    <ol className="space-y-2 border-l-2 border-line pl-4">
      {[...events].reverse().map((event) => (
        <li key={event.id} className="text-sm">
          <p className="font-medium">
            {event.fromStage
              ? `${STAGE_LABELS[event.fromStage]} → ${STAGE_LABELS[event.toStage]}`
              : `Entrou em ${STAGE_LABELS[event.toStage]}`}
          </p>
          <time dateTime={event.occurredAt} className="text-xs text-muted">
            {formatDateTime(event.occurredAt)}
          </time>
        </li>
      ))}
    </ol>
  );
}

function Detail({ application }: { application: ApplicationDetail }) {
  const actions = useApplicationActions(application.id);
  const { job, followUp } = application;

  const confirmRemoval = () => {
    if (window.confirm('Remover esta candidatura e o histórico dela?')) actions.remove.mutate();
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Card className="space-y-3 xl:col-span-2">
        <div>
          <h1 className="text-2xl font-bold break-words">{job.title}</h1>
          {job.company && <p className="text-muted">{job.company}</p>}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-48">
            <SelectField
              label="Etapa"
              value={application.stage}
              disabled={actions.move.isPending}
              onChange={(event) =>
                actions.move.mutate(applicationStageSchema.parse(event.target.value))
              }
            >
              {STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {STAGE_LABELS[stage]}
                </option>
              ))}
            </SelectField>
          </div>
          <Link to={`/vagas/${job.id}`} className={buttonClass('secondary')}>
            Ver a vaga
          </Link>
          <Link
            to={`/agenda?novo=1&candidatura=${application.id}`}
            className={buttonClass('secondary')}
          >
            Marcar na agenda
          </Link>
          <a
            href={job.url}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass('ghost')}
          >
            Publicação original ↗
          </a>
        </div>
        {followUp && (
          <div role="status" className="rounded-lg bg-warning-soft p-3 text-sm text-warning">
            <p className="mb-2">
              Sem retorno há {followUp.daysWaiting} dias. Que tal escrever a quem está recrutando?
            </p>
            <Button
              variant="secondary"
              disabled={actions.followUp.isPending}
              onClick={() => actions.followUp.mutate()}
            >
              Já fiz o follow-up
            </Button>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Acompanhamento</h2>
        {/* Uma troca de etapa muda datas no servidor: o formulário recomeça delas. */}
        <ApplicationForm
          key={`${application.stage}-${application.appliedAt}`}
          application={application}
        />
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Histórico</h2>
        <History events={application.events} />
      </Card>

      <Button
        variant="ghost"
        className="justify-self-start text-danger"
        disabled={actions.remove.isPending}
        onClick={confirmRemoval}
      >
        Remover candidatura
      </Button>
    </div>
  );
}

export function ApplicationPage() {
  const { id = '' } = useParams();
  const application = useQuery({
    queryKey: queryKeys.application(id),
    queryFn: () => applicationsApi.get(id),
  });

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <BackLink to="/candidaturas" label="Voltar ao quadro" />
      {application.isPending && <Spinner />}
      {application.isError && (
        <ErrorNotice error={application.error} onRetry={() => void application.refetch()} />
      )}
      {application.data && <Detail application={application.data} />}
    </div>
  );
}
