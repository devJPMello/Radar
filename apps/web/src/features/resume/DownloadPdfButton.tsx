import { useMutation } from '@tanstack/react-query';

import { resumeApi } from '../../lib/api/endpoints';
import { Button } from '../../ui/Button';
import { ErrorNotice } from '../../ui/feedback';

function saveFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function DownloadPdfButton({ versionId, version }: { versionId: string; version: number }) {
  const download = useMutation({
    mutationFn: () => resumeApi.pdf(versionId),
    onSuccess: (blob) => saveFile(blob, `curriculo-v${version}.pdf`),
  });

  return (
    <div className="space-y-2">
      <Button variant="secondary" disabled={download.isPending} onClick={() => download.mutate()}>
        Baixar PDF da versão {version}
      </Button>
      {download.isError && <ErrorNotice error={download.error} />}
    </div>
  );
}
