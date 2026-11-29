import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './api/client';

export const queryKeys = {
  profile: ['profile'] as const,
  uploads: ['uploads'] as const,
  upload: (id: string) => ['uploads', id] as const,
  versions: ['versions'] as const,
  version: (id: string) => ['versions', id] as const,
  feed: ['feed'] as const,
  jobs: ['jobs'] as const,
  job: (id: string) => ['job', id] as const,
  sources: ['sources'] as const,
  applications: ['applications'] as const,
  application: (id: string) => ['applications', id] as const,
  insights: ['insights'] as const,
  agenda: ['agenda'] as const,
  resumeAnalysis: (jobId: string) => ['resume-analysis', jobId] as const,
  tailorings: (jobId: string) => ['tailorings', jobId] as const,
  tailoring: (id: string) => ['tailoring', id] as const,
  coverLetter: (jobId: string) => ['cover-letter', jobId] as const,
};

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        // Erros do cliente (404, validação…) não mudam repetindo.
        retry: (failures, error) =>
          !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failures < 2,
      },
    },
  });
}
