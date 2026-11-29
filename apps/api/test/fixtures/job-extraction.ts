import type { JobExtraction } from '../../src/analysis/extraction/job-extraction.schema';

/** O que a IA responderia para uma vaga júnior remota. */
export const jobExtractionFixture = (overrides: Partial<JobExtraction> = {}): JobExtraction => ({
  realLevel: 'JUNIOR',
  minYearsExperience: 1,
  stack: ['Node.js', 'TypeScript', 'PostgreSQL', 'Docker'],
  requiredRequirements: ['APIs em Node.js'],
  niceToHaveRequirements: ['Docker'],
  contractType: 'CLT',
  workModel: 'REMOTE',
  salary: { min: 4_000, max: 5_000, currency: 'BRL', period: 'MONTH' },
  requiresEnglish: false,
  summaryLines: ['Construir APIs.', 'Pede Node.js.', 'Remoto no Brasil.'],
  ...overrides,
});
