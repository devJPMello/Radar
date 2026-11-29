import type { JobSummary, Match } from '@radar/shared';
import { Link } from 'react-router';

import { formatAge } from '../../lib/format';
import { Avatar } from '../../ui/Avatar';
import { Badge } from '../../ui/feedback';
import { JobActions } from './JobActions';
import { JobBadges } from './JobBadges';
import { ScoreBadge } from './ScoreBadge';

const MAX_SKILLS = 6;

function SkillLine({
  label,
  skills,
  tone,
}: {
  label: string;
  skills: string[];
  tone: 'good' | 'warning';
}) {
  if (!skills.length) return null;
  const hidden = skills.length - MAX_SKILLS;

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      <span className="mr-1 text-xs font-semibold text-muted">{label}:</span>
      {skills.slice(0, MAX_SKILLS).map((skill) => (
        <Badge key={skill} tone={tone}>
          {skill}
        </Badge>
      ))}
      {hidden > 0 && <span className="text-xs text-muted">e mais {hidden}</span>}
    </div>
  );
}

export function JobCard({ job, match }: { job: JobSummary; match?: Match }) {
  const sources = [...new Set(job.sources.map((source) => source.name))].join(', ');
  const company = job.company ?? 'Empresa não identificada';
  // Depois de enviada, a candidatura segue pelo quadro: não há o que fazer no cartão.
  const stage = job.application?.stage;
  const hasActions = job.dismissed || !stage || stage === 'SAVED';

  return (
    <article className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-surface p-5 shadow-card transition-colors hover:border-primary/50">
      <div className="flex items-start gap-3">
        <Avatar name={company} square className="size-11 text-sm" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold break-words">
            <Link to={`/vagas/${job.id}`} className="hover:text-primary hover:underline">
              {job.title}
            </Link>
          </h2>
          <p className="text-sm text-ink-soft">
            {[company, job.location].filter(Boolean).join(' · ')}
          </p>
          <p className="text-xs text-muted">
            {sources && `${sources} · `}
            <time dateTime={job.publishedAt}>{formatAge(job.publishedAt)}</time>
          </p>
        </div>
        {match && <ScoreBadge score={match.score} />}
      </div>
      <JobBadges job={job} />
      {match && (
        <div className="space-y-1.5">
          <SkillLine label="Você tem" skills={match.matchedSkills} tone="good" />
          <SkillLine label="Falta" skills={match.missingSkills} tone="warning" />
        </div>
      )}
      {hasActions && (
        <div className="mt-auto border-t border-line pt-3">
          <JobActions job={job} canDismiss={Boolean(match)} />
        </div>
      )}
    </article>
  );
}
