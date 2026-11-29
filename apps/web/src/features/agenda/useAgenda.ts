import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { agendaApi } from '../../lib/api/endpoints';
import { queryKeys } from '../../lib/query';

/** Os compromissos de um intervalo de dias, inclusive. */
export function useAgenda(from: string, to: string) {
  return useQuery({
    queryKey: [...queryKeys.agenda, from, to],
    queryFn: () => agendaApi.list(from, to),
    placeholderData: keepPreviousData,
  });
}
