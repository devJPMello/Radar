import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Radar } from 'lucide-react';
import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';

import { jobsApi, profileApi } from '../../lib/api/endpoints';
import { queryKeys } from '../../lib/query';
import { buttonClass } from '../../ui/button-class';
import { CardSkeletons, EmptyState, ErrorNotice } from '../../ui/feedback';
import { PageHeader } from '../../ui/PageHeader';
import { Pagination } from '../../ui/Pagination';
import { type FeedFilterKey, PAGE_SIZE, readFeedParams } from './feed-params';
import { FeedFilters } from './FeedFilters';
import { JobCard } from './JobCard';

/** Logo após salvar as preferências o feed ainda está sendo calculado. */
const EMPTY_RETRIES = 6;
const EMPTY_POLL_MS = 3_000;

export function FeedPage() {
  const [params, setParams] = useSearchParams();
  const filters = readFeedParams(params);
  const page = filters.page ?? 1;
  const hasFilters = [...params.keys()].some((key) => key !== 'page');

  const profile = useQuery({ queryKey: queryKeys.profile, queryFn: profileApi.get });
  const sources = useQuery({ queryKey: queryKeys.sources, queryFn: jobsApi.sources });
  const feed = useQuery({
    queryKey: [...queryKeys.feed, filters],
    queryFn: () => jobsApi.feed(filters),
    placeholderData: keepPreviousData,
    refetchInterval: (query) =>
      !hasFilters && query.state.data?.total === 0 && query.state.dataUpdateCount < EMPTY_RETRIES
        ? EMPTY_POLL_MS
        : false,
  });

  const change = useCallback(
    (key: FeedFilterKey | 'page', value: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value) next.set(key, value);
          else next.delete(key);
          // Mudar um filtro volta à primeira página.
          if (key !== 'page') next.delete('page');
          return next;
        },
        { replace: key === 'q' },
      ),
    [setParams],
  );

  const noPreferences = profile.data && !profile.data.preferences;

  return (
    <div className="space-y-5">
      <PageHeader
        title={filters.dismissed ? 'Vagas descartadas' : 'Seu feed'}
        description={
          feed.data && (
            <>
              {feed.data.total === 1 ? '1 vaga' : `${feed.data.total} vagas`}, da mais compatível
              para a menos.
              {feed.data.pendingAnalysis > 0 && (
                <>
                  {' '}
                  <Link to="/vagas" className="font-medium text-primary hover:underline">
                    {feed.data.pendingAnalysis} aguardando análise
                  </Link>
                  .
                </>
              )}
            </>
          )
        }
      />

      {noPreferences && (
        <EmptyState title="Configure suas preferências" icon={Radar}>
          <p className="mb-3">Elas definem o que entra no feed e como cada vaga é pontuada.</p>
          <Link to="/onboarding" className={buttonClass()}>
            Começar
          </Link>
        </EmptyState>
      )}

      {/* Em telas largas os filtros ficam ao lado, sempre à vista. */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="xl:sticky xl:top-8 xl:order-2">
          <FeedFilters
            filters={filters}
            sources={sources.data ?? []}
            hasFilters={hasFilters}
            onChange={change}
            onClear={() => setParams({})}
          />
        </div>

        <div className="@container min-w-0 space-y-4">
          {feed.isPending && <CardSkeletons />}
          {feed.isError && <ErrorNotice error={feed.error} onRetry={() => void feed.refetch()} />}
          {feed.data && (
            <>
              {feed.data.items.length === 0 && !noPreferences && (
                <EmptyState title={hasFilters ? 'Nada com estes filtros' : 'Nenhuma vaga ainda'}>
                  {hasFilters
                    ? 'Tente remover algum filtro.'
                    : 'Assim que houver vagas compatíveis, elas aparecem aqui.'}
                </EmptyState>
              )}
              <ul className="grid grid-cols-1 gap-4 @4xl:grid-cols-2">
                {feed.data.items.map((item) => (
                  <li key={item.id}>
                    <JobCard job={item} match={item.match} />
                  </li>
                ))}
              </ul>
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={feed.data.total}
                onChange={(next) => change('page', String(next))}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
