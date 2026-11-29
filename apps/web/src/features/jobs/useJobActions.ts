import { useMutation, useQueryClient } from '@tanstack/react-query';

import { jobsApi } from '../../lib/api/endpoints';
import { errorMessage } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { useToast } from '../../ui/toast-context';

export type JobAction = 'save' | 'unsave' | 'apply' | 'dismiss' | 'restore';

const MESSAGES: Record<JobAction, string> = {
  save: 'Vaga salva.',
  unsave: 'Vaga removida das salvas.',
  apply: 'Marcada como candidatura enviada.',
  dismiss: 'Vaga descartada.',
  restore: 'Vaga de volta ao feed.',
};

/** Salvar, candidatar-se, descartar e desfazer, atualizando as telas abertas. */
export function useJobActions() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: async ({ action, jobId }: { action: JobAction; jobId: string }) => {
      await jobsApi[action](jobId);
    },
    onSuccess: (_result, { action, jobId }) => {
      toast({
        message: MESSAGES[action],
        action:
          action === 'dismiss'
            ? { label: 'Desfazer', run: () => mutation.mutate({ action: 'restore', jobId }) }
            : undefined,
      });
    },
    onError: (error) => toast({ message: errorMessage(error) }),
    onSettled: (_result, _error, { jobId }) =>
      Promise.all(
        [
          queryKeys.feed,
          queryKeys.jobs,
          queryKeys.job(jobId),
          queryKeys.applications,
          queryKeys.insights,
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  });

  return mutation;
}
