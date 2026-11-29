import type { ResumeAnalysisResult } from '@radar/shared';
import type { ReactNode } from 'react';

import { SECTION_LABELS } from '../../lib/labels';
import { Badge, Card } from '../../ui/feedback';
import { Meter } from '../insights/figures';

type Proof = ResumeAnalysisResult['met'][number] & { advice?: string };

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="space-y-3">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {children}
    </Card>
  );
}

function Proofs({ items }: { items: Proof[] }) {
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.requirement} className="text-sm">
          <p className="font-medium">{item.requirement}</p>
          <blockquote className="border-l-2 border-line-strong pl-3 text-muted">
            {item.evidence}
          </blockquote>
          {!item.verified && (
            <p className="text-warning">
              Este trecho não foi encontrado no seu currículo. Confira antes de confiar.
            </p>
          )}
          {item.advice && <p className="mt-1 text-ink-soft">{item.advice}</p>}
        </li>
      ))}
    </ul>
  );
}

export function ScoreCard({ score, version }: { score: number; version: number }) {
  return (
    <Card className="space-y-2">
      <h2 className="font-semibold">Nota do currículo para esta vaga</h2>
      <p className="text-4xl font-bold">
        {score}
        <span className="text-base font-normal text-muted"> de 100</span>
      </p>
      <Meter label={`Versão ${version}`} part={score} whole={100} />
      <p className="text-xs text-muted">
        Avalia o que o currículo demonstra. É separada do score do feed.
      </p>
    </Card>
  );
}

export function AnalysisView({ result }: { result: ResumeAnalysisResult }) {
  return (
    <>
      {result.met.length > 0 && (
        <Group title="Requisitos atendidos" hint="Com o trecho do currículo que comprova.">
          <Proofs items={result.met} />
        </Group>
      )}
      {result.weaklyShown.length > 0 && (
        <Group title="Você tem, mas o currículo mostra pouco">
          <Proofs items={result.weaklyShown} />
        </Group>
      )}
      {result.missing.length > 0 && (
        <Group title="Lacunas" hint="Não aparecem no seu currículo e nunca são adicionadas a ele.">
          <ul className="list-inside list-disc text-sm text-ink-soft">
            {result.missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Group>
      )}
      {result.missingKeywords.length > 0 && (
        <Group
          title="Palavras-chave ausentes"
          hint="Termos da vaga que filtros automáticos procuram. Só use os que forem verdade."
        >
          <ul className="flex flex-wrap gap-2">
            {result.missingKeywords.map((keyword) => (
              <li key={keyword}>
                <Badge>{keyword}</Badge>
              </li>
            ))}
          </ul>
        </Group>
      )}
      {result.suggestions.length > 0 && (
        <Group title="Sugestões por seção">
          <dl className="space-y-3 text-sm">
            {result.suggestions.map((suggestion) => (
              <div key={`${suggestion.section}-${suggestion.text}`}>
                <dt className="font-medium">{SECTION_LABELS[suggestion.section]}</dt>
                <dd className="text-ink-soft">{suggestion.text}</dd>
              </div>
            ))}
          </dl>
        </Group>
      )}
    </>
  );
}
