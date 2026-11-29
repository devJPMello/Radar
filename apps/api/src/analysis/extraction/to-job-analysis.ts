import { type JobAnalysis, type Salary, uniqueStrings } from '@radar/shared';

import { levelFromTitle } from '../../matching/scoring/title-level';
import type { JobExtraction } from './job-extraction.schema';

const LIMITS = { stack: 40, skill: 60, requirements: 30, requirement: 300, line: 200 } as const;
const MAX_YEARS = 40;
const MAX_SALARY = 100_000_000;

function cleanList(values: string[], maxItems: number, maxLength: number): string[] {
  return uniqueStrings(
    values.map((value) => value.trim().slice(0, maxLength).trim()).filter(Boolean),
  ).slice(0, maxItems);
}

function amount(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  return rounded > 0 && rounded <= MAX_SALARY ? rounded : null;
}

function toSalary(salary: JobExtraction['salary']): Salary | null {
  if (!salary) return null;
  let min = amount(salary.min);
  let max = amount(salary.max);
  if (min === null && max === null) return null;
  if (min !== null && max !== null && min > max) [min, max] = [max, min];

  const currency = salary.currency?.trim().toUpperCase() ?? '';
  return {
    min,
    max,
    currency: /^[A-Z]{3}$/.test(currency) ? currency : null,
    period: salary.period,
  };
}

/** Saneia a resposta da IA. Valores impossíveis viram "não informado". */
export function toJobAnalysis(extraction: JobExtraction, title: string): JobAnalysis {
  const years = extraction.minYearsExperience;
  const requirements = (values: string[]) =>
    cleanList(values, LIMITS.requirements, LIMITS.requirement);

  return {
    realLevel: extraction.realLevel,
    titleLevel: levelFromTitle(title),
    minYearsExperience:
      years !== null && years >= 0 && years <= MAX_YEARS ? Math.floor(years) : null,
    stack: cleanList(extraction.stack, LIMITS.stack, LIMITS.skill),
    requiredRequirements: requirements(extraction.requiredRequirements),
    niceToHaveRequirements: requirements(extraction.niceToHaveRequirements),
    contractType: extraction.contractType,
    workModel: extraction.workModel,
    salary: toSalary(extraction.salary),
    requiresEnglish: extraction.requiresEnglish,
    summary: extraction.summaryLines
      .map((line) => line.trim().slice(0, LIMITS.line))
      .filter(Boolean)
      .join('\n'),
  };
}
