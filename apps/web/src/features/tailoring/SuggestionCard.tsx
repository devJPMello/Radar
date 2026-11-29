import type {
  ResumeContent,
  Tailoring,
  TailoringSuggestion,
  UpdateSuggestionInput,
} from '@radar/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';

import { tailoringApi } from '../../lib/api/endpoints';
import { VIOLATION_LABELS } from '../../lib/labels';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { Badge, Card, ErrorNotice } from '../../ui/feedback';
import { TextArea } from '../../ui/Field';
import { Comparison } from './Comparison';
import { describeTarget } from './targets';

const DECISION_BADGES = {
  ACCEPTED: <Badge tone="good">Aceita</Badge>,
  REJECTED: <Badge>Rejeitada</Badge>,
  PENDING: <Badge tone="accent">Sem decisão</Badge>,
} as const;

function Blocked({ suggestion }: { suggestion: TailoringSuggestion }) {
  return (
    <div role="status" className="rounded-lg bg-warning-soft p-3 text-sm text-warning">
      <p className="font-medium">Bloqueada: cita o que não está no seu currículo base.</p>
      <ul className="list-inside list-disc">
        {suggestion.violations.map((violation) => (
          <li key={`${violation.kind}-${violation.value}`}>
            {violation.value} ({VIOLATION_LABELS[violation.kind]})
          </li>
        ))}
      </ul>
      <p className="mt-1">
        Edite o texto para retirar esses itens. Se algum for verdade, inclua primeiro no currículo
        base e peça um novo ajuste.
      </p>
    </div>
  );
}

export function SuggestionCard({
  tailoringId,
  content,
  suggestion,
  editable,
}: {
  tailoringId: string;
  content: ResumeContent;
  suggestion: TailoringSuggestion;
  editable: boolean;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<string>();
  const { label, kind } = describeTarget(content, suggestion.targetPath);
  const proposed = suggestion.edited ?? suggestion.suggested;

  const update = useMutation({
    mutationFn: (input: UpdateSuggestionInput) =>
      tailoringApi.updateSuggestion(tailoringId, suggestion.id, input),
    onSuccess: (tailoring: Tailoring) => {
      queryClient.setQueryData(queryKeys.tailoring(tailoringId), tailoring);
      setDraft(undefined);
    },
  });

  const startEditing = () => setDraft([proposed].flat().join('\n'));
  const saveDraft = (event: FormEvent) => {
    event.preventDefault();
    if (draft === undefined) return;
    const lines = draft
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    update.mutate({ edited: kind === 'text' ? draft.trim() : lines });
  };
  const decide = (decision: 'ACCEPTED' | 'REJECTED') =>
    update.mutate({ decision: suggestion.decision === decision ? 'PENDING' : decision });

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{label}</h3>
          {suggestion.rationale && <p className="text-sm text-muted">{suggestion.rationale}</p>}
        </div>
        <div className="flex gap-2">
          {suggestion.edited !== null && <Badge>Editada por você</Badge>}
          {DECISION_BADGES[suggestion.decision]}
        </div>
      </div>

      <Comparison
        content={content}
        kind={kind}
        original={suggestion.original}
        proposed={proposed}
      />
      {suggestion.isBlocked && <Blocked suggestion={suggestion} />}
      {update.isError && <ErrorNotice error={update.error} />}

      {editable && draft !== undefined && (
        <form onSubmit={saveDraft} className="space-y-2">
          <TextArea
            label={`Seu texto para ${label}`}
            hint={kind === 'text' ? undefined : 'Um item por linha'}
            rows={kind === 'text' ? 4 : 6}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!draft.trim() || update.isPending}>
              Salvar texto
            </Button>
            <Button variant="ghost" onClick={() => setDraft(undefined)}>
              Cancelar
            </Button>
          </div>
        </form>
      )}

      {editable && draft === undefined && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant={suggestion.decision === 'ACCEPTED' ? 'primary' : 'secondary'}
            aria-pressed={suggestion.decision === 'ACCEPTED'}
            disabled={suggestion.isBlocked || update.isPending}
            onClick={() => decide('ACCEPTED')}
          >
            Aceitar
          </Button>
          <Button
            variant="secondary"
            aria-pressed={suggestion.decision === 'REJECTED'}
            disabled={update.isPending}
            onClick={() => decide('REJECTED')}
          >
            Rejeitar
          </Button>
          {kind !== 'order' && (
            <Button variant="ghost" onClick={startEditing}>
              Editar
            </Button>
          )}
          {suggestion.edited !== null && (
            <Button
              variant="ghost"
              disabled={update.isPending}
              onClick={() => update.mutate({ edited: null })}
            >
              Voltar ao sugerido
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
