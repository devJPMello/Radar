import type { JobSummary } from '@radar/shared';

import { Button } from '../../ui/Button';
import { useJobActions } from './useJobActions';

interface Props {
  job: JobSummary;
  /** Só vagas que já entraram no feed podem ser descartadas. */
  canDismiss: boolean;
}

export function JobActions({ job, canDismiss }: Props) {
  const actions = useJobActions();
  const run = (action: Parameters<typeof actions.mutate>[0]['action']) => () =>
    actions.mutate({ action, jobId: job.id });
  const stage = job.application?.stage;

  if (job.dismissed) {
    return (
      <Button variant="secondary" disabled={actions.isPending} onClick={run('restore')}>
        Restaurar
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {!stage && (
        <Button variant="secondary" disabled={actions.isPending} onClick={run('save')}>
          Salvar
        </Button>
      )}
      {stage === 'SAVED' && (
        <Button variant="secondary" disabled={actions.isPending} onClick={run('unsave')}>
          Remover das salvas
        </Button>
      )}
      {(!stage || stage === 'SAVED') && (
        <Button variant="secondary" disabled={actions.isPending} onClick={run('apply')}>
          Já me candidatei
        </Button>
      )}
      {canDismiss && (!stage || stage === 'SAVED') && (
        <Button variant="ghost" disabled={actions.isPending} onClick={run('dismiss')}>
          Descartar
        </Button>
      )}
    </div>
  );
}
