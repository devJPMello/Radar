import type {
  AgendaEvent,
  ApplicationCard,
  ApplicationDetail,
  AuthResponse,
  Insights,
  Feed,
  FeedItem,
  JobDetail,
  Match,
  Profile,
  ResumeVersion,
  Tailoring,
} from '@radar/shared';

export const session: AuthResponse = {
  accessToken: 'token-1',
  expiresIn: 900,
  user: {
    id: '01920000-0000-7000-8000-000000000001',
    name: 'Alex',
    email: 'alex@example.com',
    role: 'USER',
  },
};

export const profile: Profile = {
  preferences: {
    stack: ['React'],
    levels: ['JUNIOR'],
    workModels: ['REMOTE'],
    contractTypes: [],
    acceptsEnglish: false,
    minSalary: 3500,
  },
  baseResume: null,
  embeddingStatus: 'MISSING_DATA',
};

export const match: Match = {
  score: 88,
  stackScore: 75,
  levelScore: 100,
  similarityScore: null,
  salaryScore: 100,
  matchedSkills: ['React', 'TypeScript'],
  missingSkills: ['Kubernetes'],
  isEligible: true,
  exclusionReasons: [],
  computedAt: '2026-11-29T12:00:00.000Z',
};

export const job = (overrides: Partial<FeedItem> = {}): FeedItem => ({
  id: '01920000-0000-7000-8000-0000000000a1',
  title: 'Desenvolvedor Front-end Júnior',
  company: 'Nuvem Fictícia',
  location: 'Remoto',
  url: 'https://example.com/vagas/1',
  tags: [],
  publishedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
  closedAt: null,
  sources: [{ key: 'remotive', name: 'Remotive', url: 'https://remotive.com/vaga/1' }],
  analysisStatus: 'COMPLETED',
  analysis: {
    realLevel: 'JUNIOR',
    titleLevel: 'JUNIOR',
    minYearsExperience: 1,
    stack: ['React', 'TypeScript', 'Kubernetes'],
    requiredRequirements: ['React com TypeScript'],
    niceToHaveRequirements: [],
    contractType: 'CLT',
    workModel: 'REMOTE',
    salary: { min: 4000, max: 5000, currency: 'BRL', period: 'MONTH' },
    requiresEnglish: false,
    summary: 'Construir interfaces.\nPede React.\nRemoto.',
  },
  alerts: [],
  application: null,
  dismissed: false,
  match,
  ...overrides,
});

export const feed = (items: FeedItem[], overrides: Partial<Feed> = {}): Feed => ({
  items,
  page: 1,
  pageSize: 20,
  total: items.length,
  pendingAnalysis: 0,
  ...overrides,
});

export const detail = (overrides: Partial<JobDetail> = {}): JobDetail => ({
  ...job(),
  description: '## Sobre a vaga\n\nTrabalhe com **React**.',
  ...overrides,
});

export const draft: ResumeVersion = {
  id: '01920000-0000-7000-8000-0000000000b1',
  version: 1,
  kind: 'BASE',
  status: 'DRAFT',
  parentId: null,
  jobId: null,
  confirmedAt: null,
  createdAt: '2026-11-29T12:00:00.000Z',
  updatedAt: '2026-11-29T12:00:00.000Z',
  content: {
    basics: {
      name: 'Alex',
      headline: null,
      email: null,
      phone: null,
      location: null,
      links: [],
    },
    summary: 'Resumo extraído.',
    skills: ['React'],
    experiences: [
      {
        id: 'exp-1',
        company: 'Acme',
        role: 'Estágio',
        location: null,
        startDate: '2025-03',
        endDate: null,
        isCurrent: true,
        highlights: ['Criou telas.'],
        technologies: ['React'],
      },
    ],
    projects: [],
    education: [],
    certifications: [],
    languages: [],
  },
};

export const card = (overrides: Partial<ApplicationCard> = {}): ApplicationCard => ({
  id: '01920000-0000-7000-8000-0000000000c1',
  stage: 'SAVED',
  position: 0,
  stageChangedAt: '2026-11-20T12:00:00.000Z',
  appliedAt: null,
  nextStepAt: null,
  closedReason: null,
  followUp: null,
  resumeVersion: null,
  job: {
    id: '01920000-0000-7000-8000-0000000000a1',
    title: 'Desenvolvedor Front-end Júnior',
    company: 'Nuvem Fictícia',
    url: 'https://example.com/vagas/1',
    closedAt: null,
  },
  ...overrides,
});

export const application = (overrides: Partial<ApplicationDetail> = {}): ApplicationDetail => ({
  ...card(),
  notes: null,
  recruiterName: null,
  recruiterContact: null,
  events: [
    {
      id: '01920000-0000-7000-8000-0000000000e1',
      fromStage: null,
      toStage: 'SAVED',
      occurredAt: '2026-11-20T12:00:00.000Z',
    },
  ],
  ...overrides,
});

export const agendaEvent = (overrides: Partial<AgendaEvent> = {}): AgendaEvent => ({
  id: '01920000-0000-7000-8000-0000000000f1',
  title: 'Entrevista com o time',
  kind: 'INTERVIEW',
  date: '2026-12-02',
  startTime: '14:00',
  endTime: '15:00',
  location: 'https://meet.example.com/sala',
  notes: null,
  application: null,
  ...overrides,
});

export const insights = (overrides: Partial<Insights> = {}): Insights => ({
  applications: {
    total: 4,
    byStage: [
      { stage: 'SAVED', count: 1 },
      { stage: 'APPLIED', count: 2 },
      { stage: 'INTERVIEW', count: 1 },
      { stage: 'TECHNICAL_TEST', count: 0 },
      { stage: 'OFFER', count: 0 },
      { stage: 'CLOSED', count: 0 },
    ],
    funnel: [
      { step: 'SAVED', count: 4 },
      { step: 'APPLIED', count: 3 },
      { step: 'IN_PROCESS', count: 1 },
      { step: 'OFFER', count: 0 },
    ],
    weekly: [
      { weekStart: '2026-11-16', count: 1 },
      { weekStart: '2026-11-23', count: 2 },
    ],
    advanceRate: 1 / 3,
    medianDaysToAdvance: 6,
    awaitingFollowUp: 1,
  },
  market: {
    analyzedJobs: 12,
    juniorTitleJobs: 8,
    juniorOnlyInTitle: 2,
    salaryNotInformed: 3,
    topMissingSkills: [
      { skill: 'Docker', count: 4 },
      { skill: 'AWS', count: 2 },
    ],
    feedJobs: 7,
  },
  ...overrides,
});

export const tailoring = (overrides: Partial<Tailoring> = {}): Tailoring => ({
  id: '01920000-0000-7000-8000-0000000000d1',
  status: 'READY',
  failureReason: null,
  baseVersion: { id: '01920000-0000-7000-8000-0000000000e1', version: 1, kind: 'BASE' },
  resultVersion: null,
  scoreBefore: 55,
  scoreAfter: null,
  afterStatus: null,
  createdAt: '2026-11-29T12:00:00.000Z',
  job: { id: detail().id, title: detail().title, company: detail().company },
  baseContent: { ...draft.content, summary: 'Aplicações web.', skills: ['React', 'Git'] },
  suggestions: [
    {
      id: '01920000-0000-7000-8000-0000000000c1',
      section: 'SUMMARY',
      targetPath: 'summary',
      original: 'Aplicações web.',
      suggested: 'Aplicações web com Kubernetes.',
      edited: null,
      rationale: 'A vaga pede.',
      violations: [{ kind: 'TECHNOLOGY', value: 'Kubernetes' }],
      isBlocked: true,
      decision: 'PENDING',
    },
    {
      id: '01920000-0000-7000-8000-0000000000c2',
      section: 'SKILLS',
      targetPath: 'skills',
      original: ['React', 'Git'],
      suggested: ['Git', 'React'],
      edited: null,
      rationale: null,
      violations: [],
      isBlocked: false,
      decision: 'PENDING',
    },
  ],
  gaps: ['Kubernetes'],
  isOutdated: false,
  applicationId: null,
  ...overrides,
});
