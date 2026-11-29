import type { Match } from '@radar/shared';

import { EXCLUSION_LABELS } from '../../lib/labels';
import { Badge, Card } from '../../ui/feedback';
import { ScoreBadge } from './ScoreBadge';

const COMPONENTS = [
  ['stackScore', 'Stack'],
  ['levelScore', 'Nível'],
  ['similarityScore', 'Semelhança'],
  ['salaryScore', 'Salário'],
] as const;

function Skills({
  title,
  skills,
  tone,
  empty,
}: {
  title: string;
  skills: string[];
  tone: 'good' | 'warning';
  empty: string;
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {skills.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {skills.map((skill) => (
            <li key={skill}>
              <Badge tone={tone}>{skill}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </div>
  );
}

/** De onde vem a nota e o que a pessoa tem ou não em relação à vaga. */
export function MatchBreakdown({ match }: { match: Match }) {
  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-4">
        <ScoreBadge score={match.score} />
        <h2 className="text-lg font-semibold">Compatibilidade com você</h2>
      </div>

      {!match.isEligible && (
        <div className="rounded-lg bg-warning-soft p-3 text-sm text-warning">
          <p className="font-medium">Fora do seu feed pelas preferências:</p>
          <ul className="list-inside list-disc">
            {match.exclusionReasons.map((reason) => (
              <li key={reason}>{EXCLUSION_LABELS[reason]}</li>
            ))}
          </ul>
        </div>
      )}

      <dl className="space-y-2">
        {COMPONENTS.map(([key, label]) => {
          const value = match[key];
          return (
            <div key={key} className="grid grid-cols-[6.5rem_1fr_4.5rem] items-center gap-3">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="h-2 overflow-hidden rounded-full bg-surface-muted">
                <div className="h-full bg-primary" style={{ width: `${value ?? 0}%` }} />
              </dd>
              <dd className="text-right text-sm tabular-nums">
                {value ?? <span className="text-muted">sem dado</span>}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="text-xs text-muted">Componentes sem dado entram na conta com nota neutra.</p>

      <Skills title="Você tem" skills={match.matchedSkills} tone="good" empty="Nada em comum." />
      <Skills title="Falta" skills={match.missingSkills} tone="warning" empty="Nenhuma lacuna." />
    </Card>
  );
}
