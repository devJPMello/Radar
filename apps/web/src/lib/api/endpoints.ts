import type {
  Agenda,
  AgendaEvent,
  AgendaEventInput,
  ApplicationCard,
  ApplicationDetail,
  AuthResponse,
  Board,
  CoverLetter,
  CoverLetterState,
  ResumeAnalysis,
  ResumeAnalysisState,
  Tailoring,
  TailoringList,
  UpdateSuggestionInput,
  Insights,
  MoveApplicationInput,
  UpdateApplicationInput,
  Feed,
  FeedQuery,
  JobApplication,
  JobDetail,
  JobsQuery,
  JobSummary,
  LoginInput,
  ManualJobInput,
  ManualSubmission,
  Paginated,
  Preferences,
  Profile,
  RegisterInput,
  ResumeContent,
  ResumeUpload,
  ResumeVersion,
  ResumeVersionSummary,
  SourceOption,
} from '@radar/shared';

import { api } from './client';

const post = (body?: unknown) => ({ method: 'POST' as const, body });
const put = (body?: unknown) => ({ method: 'PUT' as const, body });
const remove = { method: 'DELETE' as const };

export const authApi = {
  login: (input: LoginInput) => api.request<AuthResponse>('/auth/login', post(input)),
  register: (input: RegisterInput) => api.request<AuthResponse>('/auth/register', post(input)),
  logout: () => api.request('/auth/logout', post({})),
};

export const profileApi = {
  get: () => api.request<Profile>('/profile'),
  savePreferences: (preferences: Preferences) =>
    api.request<Profile>('/profile/preferences', put(preferences)),
};

export const resumeApi = {
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.request<ResumeUpload>('/resumes/uploads', { method: 'POST', form });
  },
  listUploads: () => api.request<Paginated<ResumeUpload>>('/resumes/uploads'),
  getUpload: (id: string) => api.request<ResumeUpload>(`/resumes/uploads/${id}`),
  listVersions: () => api.request<Paginated<ResumeVersionSummary>>('/resumes/versions'),
  getVersion: (id: string) => api.request<ResumeVersion>(`/resumes/versions/${id}`),
  getBase: () => api.request<ResumeVersion>('/resumes/base'),
  update: (id: string, content: ResumeContent) =>
    api.request<ResumeVersion>(`/resumes/versions/${id}`, put({ content })),
  confirm: (id: string) => api.request<ResumeVersion>(`/resumes/versions/${id}/confirm`, post()),
  revise: (id: string) => api.request<ResumeVersion>(`/resumes/versions/${id}/revisions`, post()),
  pdf: (id: string) => api.download(`/resumes/versions/${id}/pdf`),
};

export const tailoringApi = {
  analysis: (jobId: string) => api.request<ResumeAnalysisState>(`/jobs/${jobId}/resume-analysis`),
  analyze: (jobId: string) =>
    api.request<ResumeAnalysis>(`/jobs/${jobId}/resume-analysis`, post({})),
  list: (jobId: string) => api.request<TailoringList>(`/jobs/${jobId}/tailorings`),
  create: (jobId: string) => api.request<Tailoring>(`/jobs/${jobId}/tailorings`, post()),
  get: (id: string) => api.request<Tailoring>(`/tailorings/${id}`),
  updateSuggestion: (id: string, suggestionId: string, input: UpdateSuggestionInput) =>
    api.request<Tailoring>(`/tailorings/${id}/suggestions/${suggestionId}`, {
      method: 'PATCH',
      body: input,
    }),
  save: (id: string) => api.request<Tailoring>(`/tailorings/${id}/save`, post()),
  coverLetter: (jobId: string) => api.request<CoverLetterState>(`/jobs/${jobId}/cover-letter`),
  writeCoverLetter: (jobId: string) =>
    api.request<CoverLetter>(`/jobs/${jobId}/cover-letter`, post({})),
};

export const jobsApi = {
  feed: (query: Partial<FeedQuery>) => api.request<Feed>('/feed', { query }),
  list: (query: Partial<JobsQuery>) => api.request<Paginated<JobSummary>>('/jobs', { query }),
  sources: () => api.request<SourceOption[]>('/jobs/sources'),
  get: (id: string) => api.request<JobDetail>(`/jobs/${id}`),
  save: (id: string) => api.request<JobApplication>(`/jobs/${id}/saved`, put()),
  unsave: (id: string) => api.request(`/jobs/${id}/saved`, remove),
  apply: (id: string) => api.request<JobApplication>(`/jobs/${id}/applied`, put()),
  dismiss: (id: string) => api.request(`/jobs/${id}/dismissed`, put()),
  restore: (id: string) => api.request(`/jobs/${id}/dismissed`, remove),
  submitManual: (input: ManualJobInput) =>
    api.request<ManualSubmission>('/jobs/manual', post(input)),
  getSubmission: (id: string) => api.request<ManualSubmission>(`/jobs/manual/${id}`),
};

export const applicationsApi = {
  board: () => api.request<Board>('/applications'),
  get: (id: string) => api.request<ApplicationDetail>(`/applications/${id}`),
  update: (id: string, input: UpdateApplicationInput) =>
    api.request<ApplicationDetail>(`/applications/${id}`, { method: 'PATCH', body: input }),
  move: (id: string, target: MoveApplicationInput) =>
    api.request<ApplicationCard>(`/applications/${id}/position`, put(target)),
  followUp: (id: string) => api.request<ApplicationDetail>(`/applications/${id}/follow-up`, post()),
  remove: (id: string) => api.request(`/applications/${id}`, remove),
};

export const agendaApi = {
  list: (from: string, to: string) => api.request<Agenda>('/agenda', { query: { from, to } }),
  create: (input: AgendaEventInput) => api.request<AgendaEvent>('/agenda', post(input)),
  update: (id: string, input: AgendaEventInput) =>
    api.request<AgendaEvent>(`/agenda/${id}`, put(input)),
  remove: (id: string) => api.request(`/agenda/${id}`, remove),
};

export const insightsApi = {
  get: () => api.request<Insights>('/insights'),
};
