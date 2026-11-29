import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { tailoringApi } from '../../lib/api/endpoints';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { Card, ErrorNotice } from '../../ui/feedback';
import { useToast } from '../../ui/toast-context';

export function CoverLetterSection({ jobId }: { jobId: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const state = useQuery({
    queryKey: queryKeys.coverLetter(jobId),
    queryFn: () => tailoringApi.coverLetter(jobId),
  });
  const write = useMutation({
    mutationFn: () => tailoringApi.writeCoverLetter(jobId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.coverLetter(jobId) }),
  });

  if (!state.data) return state.isError ? <ErrorNotice error={state.error} /> : null;
  const { coverLetter: letter, aiAvailable } = state.data;

  const copy = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast({ message: 'Carta copiada.' });
    } catch {
      toast({ message: 'Não foi possível copiar. Selecione o texto.' });
    }
  };

  return (
    <Card className="space-y-3">
      <div>
        <h2 className="font-semibold">Carta de apresentação (opcional)</h2>
        <p className="text-sm text-muted">
          Parte do último currículo ajustado para a vaga e segue a mesma regra: nada inventado.
        </p>
      </div>
      {letter && (
        <>
          <p className="rounded-lg bg-surface-muted p-4 text-sm whitespace-pre-line">
            {letter.content}
          </p>
          {letter.violations.length > 0 && (
            <p className="text-sm text-warning">
              Removemos frases que citavam o que não está no seu currículo:{' '}
              {letter.violations.map((violation) => violation.value).join(', ')}. Releia o texto
              antes de enviar.
            </p>
          )}
          <p className="text-xs text-muted">
            Escrita a partir da versão {letter.resumeVersion.version}.
          </p>
        </>
      )}
      {write.isError && <ErrorNotice error={write.error} />}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={!aiAvailable || write.isPending}
          onClick={() => write.mutate()}
        >
          {write.isPending ? 'Escrevendo…' : letter ? 'Gerar outra carta' : 'Gerar carta'}
        </Button>
        {letter && (
          <Button variant="ghost" onClick={() => void copy(letter.content)}>
            Copiar
          </Button>
        )}
      </div>
      {!aiAvailable && (
        <p className="text-xs text-muted">
          Nenhum provedor de IA configurado: novas cartas ficam indisponíveis.
        </p>
      )}
    </Card>
  );
}
