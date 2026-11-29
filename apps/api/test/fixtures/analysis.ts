import type { JobAnalysis, Preferences } from '@radar/shared';

export const analysisFixture = (overrides: Partial<JobAnalysis> = {}): JobAnalysis => ({
  realLevel: 'JUNIOR',
  titleLevel: 'JUNIOR',
  minYearsExperience: 1,
  stack: ['Node.js', 'TypeScript', 'PostgreSQL', 'Docker'],
  requiredRequirements: ['Node.js e TypeScript'],
  niceToHaveRequirements: ['Docker'],
  contractType: 'CLT',
  workModel: 'REMOTE',
  salary: { min: 4_000, max: 5_000, currency: 'BRL', period: 'MONTH' },
  requiresEnglish: false,
  summary: 'Construir APIs.\nTime pequeno.\nRemoto no Brasil.',
  ...overrides,
});

export const preferencesFixture = (overrides: Partial<Preferences> = {}): Preferences => ({
  stack: ['Node.js'],
  levels: ['JUNIOR'],
  workModels: ['REMOTE'],
  contractTypes: ['CLT', 'PJ'],
  acceptsEnglish: false,
  minSalary: 3_500,
  ...overrides,
});
