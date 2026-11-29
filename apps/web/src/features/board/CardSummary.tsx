import type { ApplicationCard } from '@radar/shared';

import { formatDate, formatDateTime } from '../../lib/format';
import { CLOSED_REASON_LABELS } from '../../lib/labels';
import { Badge } from '../../ui/feedback';

/** As informações de um cartão, também usadas na cópia que segue o ponteiro. */
export function CardSummary({ card }: { card: ApplicationCard }) {
  return (
    <ul className="flex flex-wrap gap-1.5 empty:hidden">
      {card.followUp && (
        <li>
          <Badge tone="warning">Sem retorno há {card.followUp.daysWaiting} dias</Badge>
        </li>
      )}
      {card.nextStepAt && (
        <li>
          <Badge tone="accent">Próximo passo: {formatDateTime(card.nextStepAt)}</Badge>
        </li>
      )}
      {card.appliedAt && (
        <li>
          <Badge>Enviada em {formatDate(card.appliedAt)}</Badge>
        </li>
      )}
      {card.closedReason && (
        <li>
          <Badge>{CLOSED_REASON_LABELS[card.closedReason]}</Badge>
        </li>
      )}
      {card.resumeVersion && (
        <li>
          <Badge>Currículo v{card.resumeVersion.version}</Badge>
        </li>
      )}
      {card.job.closedAt && (
        <li>
          <Badge tone="warning">Vaga encerrada na fonte</Badge>
        </li>
      )}
    </ul>
  );
}
