import { RESUME_UPLOAD_MAX_BYTES } from '@radar/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ChangeEvent, useEffect, useState } from 'react';

import { resumeApi } from '../../lib/api/endpoints';
import { failureLabel } from '../../lib/labels';
import { queryKeys } from '../../lib/query';
import { Button } from '../../ui/Button';
import { ErrorNotice, Spinner } from '../../ui/feedback';

const POLL_MS = 1_500;

/** Envia o PDF, acompanha a leitura por IA e avisa quando o rascunho está pronto. */
export function ResumeUploader({ onReady }: { onReady: (versionId: string) => void }) {
  const queryClient = useQueryClient();
  const [uploadId, setUploadId] = useState<string>();
  const [fileError, setFileError] = useState<string>();

  // Retoma um upload ou rascunho que ficou pela metade.
  const uploads = useQuery({ queryKey: queryKeys.uploads, queryFn: resumeApi.listUploads });
  const versions = useQuery({ queryKey: queryKeys.versions, queryFn: resumeApi.listVersions });
  const draft = versions.data?.items.find((v) => v.kind === 'BASE' && v.status === 'DRAFT');
  const latest = uploads.data?.items[0];
  const activeId = uploadId ?? (latest?.status === 'PENDING' ? latest.id : undefined);

  const upload = useQuery({
    queryKey: queryKeys.upload(activeId ?? ''),
    queryFn: () => resumeApi.getUpload(activeId!),
    enabled: Boolean(activeId),
    refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? POLL_MS : false),
  });

  const send = useMutation({
    mutationFn: resumeApi.upload,
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.upload(result.id), result);
      setUploadId(result.id);
    },
  });

  const readyId = upload.data?.status === 'COMPLETED' ? upload.data.resumeVersionId : null;
  useEffect(() => {
    if (!readyId) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.versions, exact: true });
    onReady(readyId);
  }, [readyId, onReady, queryClient]);

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Permite escolher o mesmo arquivo de novo depois de uma falha.
    event.target.value = '';
    if (!file) return;
    if (file.size > RESUME_UPLOAD_MAX_BYTES) {
      setFileError('O arquivo precisa ter no máximo 5 MB.');
      return;
    }
    setFileError(undefined);
    send.mutate(file);
  };

  if (send.isPending || upload.data?.status === 'PENDING') {
    return <Spinner label="Lendo seu currículo. Isso pode levar um minuto…" />;
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-ink-soft">Currículo em PDF</span>
        <input
          type="file"
          accept="application/pdf,.pdf"
          onChange={choose}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-medium file:text-on-primary hover:file:bg-primary-strong"
        />
      </label>
      <p className="text-xs text-muted">
        O arquivo não é armazenado, apenas o texto. Você confere os dados antes de usá-los.
      </p>
      {fileError && <ErrorNotice error={new Error(fileError)} />}
      {send.isError && <ErrorNotice error={send.error} />}
      {upload.data?.status === 'FAILED' && (
        <ErrorNotice error={new Error(failureLabel(upload.data.failureReason))} />
      )}
      {draft && (
        <Button variant="secondary" onClick={() => onReady(draft.id)}>
          Continuar a conferência do rascunho (versão {draft.version})
        </Button>
      )}
    </div>
  );
}
