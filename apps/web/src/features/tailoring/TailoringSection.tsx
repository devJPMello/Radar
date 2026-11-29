import { LOW_RESUME_SCORE, type TailoringSummary } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';

import { tailoringApi } from '../../lib/api/endpoints';
import { failureLabel } from '../../lib/labels';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/button-class';
import { Card, ErrorNotice } from '../../ui/feedback';
import { DownloadPdfButton } from '../resume/DownloadPdfButton';
import { ScoreChange } from './ScoreChange';

function Round({ item }: { item: TailoringSummary }) {
  const saved = item.resultVersion;
  const title = saved
    ? `Versão ${saved.version}, ajustada a partir da ${item.baseVersion.version}`
    : `Ajuste da versão ${item.baseVersion.version}`;

  return (
    <li className="space-y-2 border-t border-line pt-3 text-sm">
      <p className="font-medium">{title}</p>
      {item.status === 'PENDING' && <p>Escrevendo sugestões…</p>}
      {item.status === 'READY' && <p>Sugestões aguardando sua decisão.</p>}
      {item.status === 'FAILED' && (
        <p className="text-warning">
          {failureLabel(item.failureReason, 'O ajuste não foi concluído.')}
        </p>
      )}
      {saved && <ScoreChange tailoring={item} />}
      <div className="flex flex-wrap items-start gap-2">
        <Link to={`/ajustes/${item.id}`} className={buttonClass('secondary')}>
          {item.status === 'READY' ? 'Revisar sugestões' : 'Ver comparação'}
        </Link>
        {saved && <DownloadPdfButton versionId={saved.id} version={saved.version} />}
      </div>
    </li>
  );
}

/** Pedir um ajuste e rever os anteriores. */
export function TailoringSection({
  jobId,
  score,
  aiAvailable,
}: {
  jobId: string;
  score: number | null;
  aiAvailable: boolean;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const list = useQuery({
    queryKey: queryKeys.tailorings(jobId),
    queryFn: () => tailoringApi.list(jobId),
  });
  const create = useMutation({
    mutationFn: () => tailoringApi.create(jobId),
    onSuccess: async (tailoring) => {
      queryClient.setQueryData(queryKeys.tailoring(tailoring.id), tailoring);
      await queryClient.invalidateQueries({ queryKey: queryKeys.tailorings(jobId) });
      void navigate(`/ajustes/${tailoring.id}`);
    },
  });

  const items = list.data?.items ?? [];
  const open = items.some((item) => item.status === 'READY' || item.status === 'PENDING');
  const adjusted = items.some((item) => item.status === 'SAVED');
  // A nota é a do currículo base: com uma versão já salva, não há o que cobrar.
  const low = !adjusted && score !== null && score < LOW_RESUME_SCORE;
  const invitation = adjusted
    ? 'Já há uma versão ajustada abaixo. Se quiser, peça outra.'
    : low
      ? 'A nota está baixa. A IA pode reorganizar e reescrever o que você já tem.'
      : 'Seu currículo já está bem alinhado. Se quiser, ainda dá para refiná-lo.';
  // Com um ajuste aberto, o caminho é o link dele; um novo pedido o repetiria.
  const canAsk = score !== null && !open;

  if (!canAsk && !items.length) return null;

  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Ajuste para esta vaga</h2>
      {canAsk && (
        <>
          <p className="text-sm text-muted">
            {invitation} Nada novo é inventado, e você decide cada mudança.
          </p>
          <Button
            variant={low ? 'primary' : 'secondary'}
            disabled={!aiAvailable || create.isPending}
            onClick={() => create.mutate()}
          >
            Ajustar currículo para esta vaga
          </Button>
          {!aiAvailable && (
            <p className="text-xs text-muted">
              Nenhum provedor de IA configurado: novos ajustes ficam indisponíveis.
            </p>
          )}
        </>
      )}
      {create.isError && <ErrorNotice error={create.error} />}
      {list.isError && <ErrorNotice error={list.error} />}
      {items.length > 0 && (
        <ul className="space-y-3">
          {items.map((item) => (
            <Round key={item.id} item={item} />
          ))}
        </ul>
      )}
    </Card>
  );
}
