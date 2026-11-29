import type { Board } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { applicationsApi } from '../../lib/api/endpoints';
import { errorMessage } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { useToast } from '../../ui/toast-context';
import { moveCard, type Target } from './board-moves';

export function useBoard() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const board = useQuery({ queryKey: queryKeys.applications, queryFn: applicationsApi.board });

  const mutation = useMutation({
    mutationFn: ({ id, target }: { id: string; target: Target; previous: Board }) =>
      applicationsApi.move(id, target),
    onError: (error, { previous }) => {
      // A tela volta ao que estava antes do movimento.
      queryClient.setQueryData(queryKeys.applications, previous);
      toast({ message: errorMessage(error) });
    },
    onSettled: () =>
      Promise.all(
        [queryKeys.applications, queryKeys.feed, queryKeys.jobs, queryKeys.insights].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });

  /** Aplica o movimento na hora e confirma com a API em seguida. */
  const move = (id: string, target: Target) => {
    const previous = queryClient.getQueryData<Board>(queryKeys.applications);
    if (!previous) return;
    void queryClient.cancelQueries({ queryKey: queryKeys.applications, exact: true });
    queryClient.setQueryData<Board>(queryKeys.applications, {
      items: moveCard(previous.items, id, target),
    });
    mutation.mutate({ id, target, previous });
  };

  return { board, move };
}
