import type { JobSummary } from '@radar/shared';

import { formatSalary } from '../../lib/format';
import {
  ALERT_LABELS,
  CONTRACT_LABELS,
  LEVEL_LABELS,
  STAGE_LABELS,
  WORK_MODEL_LABELS,
} from '../../lib/labels';
import { Badge } from '../../ui/feedback';

/** Selos com o que a análise descobriu, e os alertas da vaga. */
export function JobBadges({ job }: { job: JobSummary }) {
  const { analysis, alerts, application, analysisStatus } = job;

  return (
    <ul className="flex flex-wrap gap-1.5">
      {application && (
        <li>
          <Badge tone="accent">Candidatura: {STAGE_LABELS[application.stage]}</Badge>
        </li>
      )}
      {analysis?.realLevel && (
        <li>
          <Badge>{LEVEL_LABELS[analysis.realLevel]}</Badge>
        </li>
      )}
      {analysis?.workModel && (
        <li>
          <Badge>{WORK_MODEL_LABELS[analysis.workModel]}</Badge>
        </li>
      )}
      {analysis?.contractType && (
        <li>
          <Badge>{CONTRACT_LABELS[analysis.contractType]}</Badge>
        </li>
      )}
      {analysis?.salary && (
        <li>
          <Badge tone="good">{formatSalary(analysis.salary)}</Badge>
        </li>
      )}
      {analysis?.requiresEnglish && (
        <li>
          <Badge>Exige inglês</Badge>
        </li>
      )}
      {analysisStatus === 'PENDING' && !analysis && (
        <li>
          <Badge>Aguardando análise</Badge>
        </li>
      )}
      {analysisStatus === 'FAILED' && (
        <li>
          <Badge tone="warning">Falha na análise</Badge>
        </li>
      )}
      {alerts.map((alert) => (
        <li key={alert}>
          <Badge tone="warning">⚠ {ALERT_LABELS[alert]}</Badge>
        </li>
      ))}
    </ul>
  );
}
