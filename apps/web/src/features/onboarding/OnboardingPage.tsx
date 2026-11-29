import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';

import { profileApi, resumeApi } from '../../lib/api/endpoints';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { Card, ErrorNotice, Spinner } from '../../ui/feedback';
import { PageHeader } from '../../ui/PageHeader';
import { useToast } from '../../ui/toast-context';
import { PreferencesForm } from '../profile/PreferencesForm';
import { ResumeEditor } from '../resume/ResumeEditor';
import { ResumeUploader } from '../resume/ResumeUploader';

type Step = 'resume' | 'preferences';

const STEPS: [Step, string][] = [
  ['resume', '1. Currículo'],
  ['preferences', '2. Preferências'],
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState<Step>();
  const [draftId, setDraftId] = useState<string>();

  const profile = useQuery({ queryKey: queryKeys.profile, queryFn: profileApi.get });
  const hasResume = Boolean(profile.data?.baseResume);
  const base = useQuery({
    queryKey: queryKeys.version('base'),
    queryFn: resumeApi.getBase,
    enabled: hasResume,
  });
  const onReady = useCallback((id: string) => setDraftId(id), []);

  if (profile.isPending) return <Spinner />;
  if (profile.isError) {
    return <ErrorNotice error={profile.error} onRetry={() => void profile.refetch()} />;
  }
  const step = chosen ?? (hasResume ? 'preferences' : 'resume');

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="Vamos configurar seu radar"
        description="Dois passos para o feed mostrar o que combina com você."
      />
      <ol className="grid grid-cols-2 gap-3 text-sm">
        {STEPS.map(([key, label]) => (
          <li
            key={key}
            aria-current={step === key ? 'step' : undefined}
            className={`border-t-4 pt-2 ${
              step === key
                ? 'border-primary font-semibold text-primary-strong'
                : 'border-line text-muted'
            }`}
          >
            {label}
          </li>
        ))}
      </ol>

      {step === 'resume' ? (
        <>
          <Card>
            {draftId ? (
              <ResumeEditor
                versionId={draftId}
                onConfirmed={() => {
                  toast({ message: 'Currículo confirmado.' });
                  void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
                  setChosen('preferences');
                }}
              />
            ) : (
              <ResumeUploader onReady={onReady} />
            )}
          </Card>
          <Button variant="ghost" onClick={() => setChosen('preferences')}>
            Pular por enquanto
          </Button>
        </>
      ) : (
        <Card>
          {hasResume && base.isPending ? (
            <Spinner />
          ) : (
            <PreferencesForm
              initial={profile.data.preferences}
              suggestions={base.data?.content.skills}
              submitLabel="Salvar e ver as vagas"
              onSaved={() => void navigate('/')}
            />
          )}
        </Card>
      )}
    </div>
  );
}
