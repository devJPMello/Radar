import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';

import { jobsApi } from '../../lib/api/endpoints';
import { queryKeys } from '../../lib/query';
import { useHasSidebar } from '../../lib/use-media-query';
import { buttonClass } from '../../ui/button-class';
import { CardSkeletons, EmptyState, ErrorNotice } from '../../ui/feedback';
import { PageHeader } from '../../ui/PageHeader';
import { Pagination } from '../../ui/Pagination';
import { PAGE_SIZE } from './feed-params';
import { JobCard } from './JobCard';
import { SearchInput } from './SearchInput';

/** Tudo o que foi coletado, analisado ou não, sem filtros de preferências. */
export function JobsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  // Sem a barra lateral à vista, o atalho para adicionar fica na própria tela.
  const hasSidebar = useHasSidebar();
  const page = Math.max(1, Number(params.get('page')) || 1);

  const jobs = useQuery({
    queryKey: [...queryKeys.jobs, { q, page }],
    queryFn: () => jobsApi.list({ q: q || undefined, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const search = useCallback(
    (value: string) => setParams(value ? { q: value } : {}, { replace: true }),
    [setParams],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Todas as vagas"
        description="Tudo o que está aberto, das mais recentes às mais antigas."
        actions={
          !hasSidebar && (
            <Link to="/vagas/nova" className={buttonClass()}>
              Adicionar vaga
            </Link>
          )
        }
      />
      <div className="max-w-xl">
        <SearchInput value={q} onChange={search} />
      </div>

      {jobs.isPending && <CardSkeletons />}
      {jobs.isError && <ErrorNotice error={jobs.error} onRetry={() => void jobs.refetch()} />}
      {jobs.data && (
        <>
          {jobs.data.items.length === 0 && (
            <EmptyState title="Nenhuma vaga encontrada">
              {q ? 'Tente outro termo.' : 'A coleta ainda não trouxe vagas.'}
            </EmptyState>
          )}
          <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2 min-[112rem]:grid-cols-3">
            {jobs.data.items.map((job) => (
              <li key={job.id}>
                <JobCard job={job} />
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={jobs.data.total}
            onChange={(next) => setParams({ ...(q ? { q } : {}), page: String(next) })}
          />
        </>
      )}
    </div>
  );
}
