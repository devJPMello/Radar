import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';

import { queryKeys } from '../../lib/query';
import { Card } from '../../ui/feedback';
import { PageHeader } from '../../ui/PageHeader';
import { useToast } from '../../ui/toast-context';
import { ResumeEditor } from './ResumeEditor';

export function ResumePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Currículo" back={{ to: '/perfil', label: 'Voltar ao perfil' }} />
      <Card>
        <ResumeEditor
          versionId={id}
          onConfirmed={() => {
            toast({ message: 'Currículo confirmado.' });
            void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            void navigate('/perfil');
          }}
        />
      </Card>
    </div>
  );
}
