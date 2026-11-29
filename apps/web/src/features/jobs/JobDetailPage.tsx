import type { JobAnalysis, JobDetail } from '@radar/shared';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, FileSearch } from 'lucide-react';
import { Link, useParams } from 'react-router';

import { jobsApi } from '../../lib/api/endpoints';
import { formatDate } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { Avatar } from '../../ui/Avatar';
import { buttonClass } from '../../ui/button-class';
import { Card, ErrorNotice, Spinner } from '../../ui/feedback';
import { BackLink } from '../../ui/PageHeader';
import { JobActions } from './JobActions';
import { JobBadges } from './JobBadges';
import { Markdown } from './Markdown';
import { MatchBreakdown } from './MatchBreakdown';

function Requirements({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      <ul className="list-inside list-disc text-sm text-ink-soft">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function Analysis({ analysis }: { analysis: JobAnalysis }) {
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">Resumo da IA</h2>
      <p className="text-sm whitespace-pre-line text-ink-soft">{analysis.summary}</p>
      {analysis.minYearsExperience !== null && (
        <p className="text-sm text-ink-soft">
          Experiência mínima pedida:{' '}
          <strong>
            {analysis.minYearsExperience === 1 ? '1 ano' : `${analysis.minYearsExperience} anos`}
          </strong>
        </p>
      )}
      <Requirements title="Requisitos obrigatórios" items={analysis.requiredRequirements} />
      <Requirements title="Desejáveis" items={analysis.niceToHaveRequirements} />
      <p className="text-xs text-muted">
        Gerado por IA a partir do anúncio. Confira sempre a descrição original.
      </p>
    </Card>
  );
}

function Detail({ job }: { job: JobDetail }) {
  const company = job.company ?? 'Empresa não identificada';

  return (
    <article className="space-y-4">
      <Card className="space-y-4">
        <div className="flex items-start gap-4">
          <Avatar name={company} square className="size-14 text-lg" />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold break-words">{job.title}</h1>
            <p className="text-ink-soft">{[company, job.location].filter(Boolean).join(' · ')}</p>
            <p className="text-xs text-muted">Publicada em {formatDate(job.publishedAt)}</p>
          </div>
        </div>
        <JobBadges job={job} />
        {job.closedAt && (
          <p role="status" className="text-sm font-medium text-warning">
            Esta vaga foi encerrada na fonte.
          </p>
        )}
        {job.dismissed && <p className="text-sm text-muted">Você descartou esta vaga.</p>}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <a href={job.url} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
            Candidatar-se
            <ExternalLink className="size-4" aria-hidden />
          </a>
          <Link to={`/vagas/${job.id}/curriculo`} className={buttonClass('secondary')}>
            <FileSearch className="size-4" aria-hidden />
            Analisar meu currículo para esta vaga
          </Link>
          <JobActions job={job} canDismiss={Boolean(job.match)} />
          {job.application && (
            <Link to={`/candidaturas/${job.application.id}`} className={buttonClass('ghost')}>
              Abrir no quadro
            </Link>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        {job.match && (
          <div className="xl:sticky xl:top-8 xl:order-2">
            <MatchBreakdown match={job.match} />
          </div>
        )}
        <div className={`min-w-0 space-y-4 ${job.match ? '' : 'xl:col-span-2'}`}>
          {job.analysis && <Analysis analysis={job.analysis} />}

          <Card className="space-y-3">
            <h2 className="text-lg font-semibold">Descrição original</h2>
            <Markdown>{job.description}</Markdown>
            {/* Os termos das fontes pedem crédito e link para a publicação. */}
            <ul className="border-t border-line pt-3 text-sm">
              {job.sources.map((source) => (
                <li key={source.url}>
                  Fonte:{' '}
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    {source.name}
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </article>
  );
}

export function JobDetailPage() {
  const { id = '' } = useParams();
  const job = useQuery({ queryKey: queryKeys.job(id), queryFn: () => jobsApi.get(id) });

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <BackLink to="/" label="Voltar ao feed" />
      {job.isPending && <Spinner />}
      {job.isError && <ErrorNotice error={job.error} onRetry={() => void job.refetch()} />}
      {job.data && <Detail job={job.data} />}
    </div>
  );
}
