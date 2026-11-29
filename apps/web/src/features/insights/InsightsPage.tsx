import { FOLLOW_UP_AFTER_DAYS, type FunnelStep, type Insights } from '@radar/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { insightsApi } from '../../lib/api/endpoints';
import { queryKeys } from '../../lib/query';
import { Card, EmptyState, ErrorNotice, Spinner } from '../../ui/feedback';
import { PageHeader } from '../../ui/PageHeader';
import { type Datum, FUNNEL_RAMP } from './chart-theme';
import { ChartCard } from './ChartCard';
import { Columns, HorizontalBars } from './charts';
import { Meter, StatTile } from './figures';

const STEP_LABELS: Record<FunnelStep, string> = {
  SAVED: 'No quadro',
  APPLIED: 'Enviadas',
  IN_PROCESS: 'Entrevista ou teste',
  OFFER: 'Proposta',
};

/** "2026-11-23" vira "23/11". */
const shortDate = (isoDate: string) => `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;

function ApplicationInsights({ data }: { data: Insights['applications'] }) {
  if (!data.total) {
    return (
      <EmptyState title="Ainda não há candidaturas">
        Salve vagas no{' '}
        <Link to="/" className="text-primary hover:underline">
          feed
        </Link>{' '}
        para acompanhar seus números.
      </EmptyState>
    );
  }

  const funnel: Datum[] = data.funnel.map(({ step, count }, index) => ({
    label: STEP_LABELS[step],
    value: count,
    fill: FUNNEL_RAMP[index],
  }));
  const weekly: Datum[] = data.weekly.map(({ weekStart, count }) => ({
    label: shortDate(weekStart),
    value: count,
  }));
  const sent = funnel[1]?.value ?? 0;

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Candidaturas enviadas" value={String(sent)} />
        <StatTile
          label="Chegaram a entrevista ou teste"
          value={data.advanceRate === null ? '—' : `${Math.round(data.advanceRate * 100)}%`}
          note="das enviadas"
        />
        <StatTile
          label="Dias até avançar"
          value={data.medianDaysToAdvance === null ? '—' : String(data.medianDaysToAdvance)}
          note="mediana"
        />
        <StatTile
          label="Aguardando follow-up"
          value={String(data.awaitingFollowUp)}
          note={`paradas há ${FOLLOW_UP_AFTER_DAYS} dias ou mais`}
        />
      </dl>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <ChartCard
          title="Funil das candidaturas"
          description="Quantas chegaram a cada etapa."
          table={{ category: 'Etapa', value: 'Candidaturas', rows: funnel }}
        >
          <HorizontalBars data={funnel} unit="Candidaturas" />
        </ChartCard>

        <ChartCard
          title="Envios por semana"
          description="Candidaturas enviadas nas últimas oito semanas."
          table={{ category: 'Semana', value: 'Envios', rows: weekly }}
        >
          <Columns data={weekly} unit="Envios" />
        </ChartCard>
      </div>
    </>
  );
}

function MarketInsights({ data }: { data: Insights['market'] }) {
  if (!data.analyzedJobs) {
    return (
      <EmptyState title="Nenhuma vaga analisada ainda">
        Os números do mercado aparecem depois da análise das vagas.
      </EmptyState>
    );
  }
  const skills: Datum[] = data.topMissingSkills.map(({ skill, count }) => ({
    label: skill,
    value: count,
  }));

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
      <Card className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">O que os anúncios escondem</h2>
          <p className="text-sm text-muted">
            Entre as {data.analyzedJobs} vagas abertas já analisadas.
          </p>
        </div>
        <Meter
          label="Júnior só no título"
          part={data.juniorOnlyInTitle}
          whole={data.juniorTitleJobs}
        />
        <Meter
          label="Salário não informado"
          part={data.salaryNotInformed}
          whole={data.analyzedJobs}
        />
      </Card>

      {skills.length > 0 ? (
        <ChartCard
          title="O que mais falta"
          description={`Tecnologias pedidas nas ${data.feedJobs} vagas do seu feed que você ainda não tem.`}
          table={{ category: 'Tecnologia', value: 'Vagas', rows: skills }}
        >
          <HorizontalBars data={skills} unit="Vagas" />
        </ChartCard>
      ) : (
        <EmptyState title="Nenhuma lacuna no seu feed">
          As vagas do feed não pedem tecnologias que faltem no seu perfil.
        </EmptyState>
      )}
    </div>
  );
}

export function InsightsPage() {
  const insights = useQuery({ queryKey: queryKeys.insights, queryFn: insightsApi.get });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Painel"
        description="Como andam as suas candidaturas e o que as vagas estão pedindo."
      />
      {insights.isPending && <Spinner />}
      {insights.isError && (
        <ErrorNotice error={insights.error} onRetry={() => void insights.refetch()} />
      )}
      {insights.data && (
        <>
          <ApplicationInsights data={insights.data.applications} />
          <MarketInsights data={insights.data.market} />
        </>
      )}
    </div>
  );
}
