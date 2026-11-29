import type { Profile } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useNavigate } from 'react-router';

import { profileApi, resumeApi } from '../../lib/api/endpoints';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { Card, ErrorNotice, Spinner } from '../../ui/feedback';
import { PageHeader } from '../../ui/PageHeader';
import { useToast } from '../../ui/toast-context';
import { ResumeUploader } from '../resume/ResumeUploader';
import { PreferencesForm } from './PreferencesForm';

const EMBEDDING_TEXT: Record<Profile['embeddingStatus'], string> = {
  READY: 'Seu perfil já entra no cálculo de semelhança com as vagas.',
  PENDING: 'O perfil está sendo processado para o cálculo de semelhança.',
  MISSING_DATA: 'Confirme o currículo e salve as preferências para completar o score.',
  UNAVAILABLE: 'Sem provedor de IA configurado: a semelhança entra no score com nota neutra.',
};

export function ProfilePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: queryKeys.profile, queryFn: profileApi.get });
  const resume = profile.data?.baseResume;
  const base = useQuery({
    queryKey: queryKeys.version('base'),
    queryFn: resumeApi.getBase,
    enabled: Boolean(resume),
  });

  const revise = useMutation({
    mutationFn: (id: string) => resumeApi.revise(id),
    onSuccess: (draft) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.versions });
      void navigate(`/curriculo/${draft.id}`);
    },
  });
  const review = useCallback((id: string) => void navigate(`/curriculo/${id}`), [navigate]);

  if (profile.isPending) return <Spinner />;
  if (profile.isError) {
    return <ErrorNotice error={profile.error} onRetry={() => void profile.refetch()} />;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title="Perfil" description={EMBEDDING_TEXT[profile.data.embeddingStatus]} />

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Currículo base</h2>
          {resume ? (
            <>
              <p className="text-sm text-muted">
                Versão {resume.version}
                {base.data && `, com ${base.data.content.skills.length} habilidades`}.
              </p>
              {revise.isError && <ErrorNotice error={revise.error} />}
              <Button
                variant="secondary"
                disabled={revise.isPending}
                onClick={() => revise.mutate(resume.id)}
              >
                Editar currículo
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted">Você ainda não confirmou um currículo.</p>
          )}
          <details>
            <summary className="cursor-pointer text-sm font-medium text-primary">
              Enviar um PDF {resume ? 'novo' : ''}
            </summary>
            <div className="mt-3">
              <ResumeUploader onReady={review} />
            </div>
          </details>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Preferências</h2>
          <PreferencesForm
            initial={profile.data.preferences}
            suggestions={base.data?.content.skills}
            submitLabel="Salvar preferências"
            onSaved={() =>
              toast({ message: 'Preferências salvas. O feed é recalculado em instantes.' })
            }
          />
        </Card>
      </div>
    </div>
  );
}
