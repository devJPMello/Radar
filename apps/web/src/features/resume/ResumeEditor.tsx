import { zodResolver } from '@hookform/resolvers/zod';
import { type ResumeContent, resumeContentSchema, type ResumeVersion } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormProvider, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { resumeApi } from '../../lib/api/endpoints';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { ErrorNotice, Spinner } from '../../ui/feedback';
import { useToast } from '../../ui/toast-context';
import { DownloadPdfButton } from './DownloadPdfButton';
import {
  BasicsSection,
  CertificationsSection,
  EducationSection,
  ExperiencesSection,
  LanguagesSection,
  ProjectsSection,
  SkillsSection,
} from './ResumeSections';

interface Props {
  versionId: string;
  onConfirmed: () => void;
}

/** Conferência dos dados extraídos: nada vira base sem a pessoa confirmar. */
export function ResumeEditor({ versionId, onConfirmed }: Props) {
  const version = useQuery({
    queryKey: queryKeys.version(versionId),
    queryFn: () => resumeApi.getVersion(versionId),
    // Refetch em segundo plano não pode sobrescrever o que está sendo digitado.
    staleTime: Number.POSITIVE_INFINITY,
  });

  if (version.isPending) return <Spinner />;
  if (version.isError) {
    return <ErrorNotice error={version.error} onRetry={() => void version.refetch()} />;
  }
  if (version.data.status === 'CONFIRMED') return <ConfirmedNotice version={version.data} />;

  return <DraftForm key={versionId} version={version.data} onConfirmed={onConfirmed} />;
}

function ConfirmedNotice({ version }: { version: ResumeVersion }) {
  const navigate = useNavigate();
  const revise = useMutation({
    mutationFn: () => resumeApi.revise(version.id),
    onSuccess: (draft) => void navigate(`/curriculo/${draft.id}`),
  });

  if (version.kind === 'TAILORED') {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">
          A versão {version.version} foi ajustada para uma vaga e não muda.
        </p>
        <DownloadPdfButton versionId={version.id} version={version.version} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        A versão {version.version} está confirmada e não muda. Para alterar algo, crie uma revisão.
      </p>
      {revise.isError && <ErrorNotice error={revise.error} />}
      <div className="flex flex-wrap items-start gap-2">
        <Button disabled={revise.isPending} onClick={() => revise.mutate()}>
          Criar revisão
        </Button>
        <DownloadPdfButton versionId={version.id} version={version.version} />
      </div>
    </div>
  );
}

function DraftForm({ version, onConfirmed }: { version: ResumeVersion; onConfirmed: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const form = useForm<ResumeContent>({
    resolver: zodResolver(resumeContentSchema),
    defaultValues: version.content,
  });

  const save = useMutation({
    mutationFn: async ({ content, confirm }: { content: ResumeContent; confirm: boolean }) => {
      const saved = await resumeApi.update(version.id, content);
      return confirm ? resumeApi.confirm(version.id) : saved;
    },
    onSuccess: (saved, { confirm }) => {
      queryClient.setQueryData(queryKeys.version(version.id), saved);
      if (!confirm) {
        toast({ message: 'Rascunho salvo.' });
        return;
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.versions });
      void queryClient.invalidateQueries({ queryKey: queryKeys.feed });
      onConfirmed();
    },
  });

  const submit = (confirm: boolean) =>
    form.handleSubmit((content) => save.mutate({ content, confirm }));
  const invalid = Object.keys(form.formState.errors).length > 0;

  return (
    <FormProvider {...form}>
      <form onSubmit={(event) => void submit(true)(event)} noValidate className="space-y-8">
        <p className="text-sm text-muted">
          Confira o que foi lido do seu currículo e corrija o que for preciso. Esta versão será a
          fonte de todas as análises.
        </p>
        <BasicsSection />
        <SkillsSection />
        <ExperiencesSection />
        <ProjectsSection />
        <EducationSection />
        <CertificationsSection />
        <LanguagesSection />

        {invalid && <ErrorNotice error={new Error('Há campos a corrigir no formulário.')} />}
        {save.isError && <ErrorNotice error={save.error} />}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={save.isPending}>
            Confirmar currículo
          </Button>
          <Button
            variant="secondary"
            disabled={save.isPending}
            onClick={() => void submit(false)()}
          >
            Salvar rascunho
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
