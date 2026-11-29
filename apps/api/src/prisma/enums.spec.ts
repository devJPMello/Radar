import {
  agendaEventKindSchema,
  applicationStageSchema,
  closedReasonSchema,
  contractTypeSchema,
  aiTaskStatusSchema,
  exclusionReasonSchema,
  resumeKindSchema,
  resumeSectionSchema,
  resumeStatusSchema,
  salaryPeriodSchema,
  seniorityLevelSchema,
  suggestionDecisionSchema,
  tailoringStatusSchema,
  workModelSchema,
} from '@radar/shared';

import {
  AgendaEventKind,
  AiTaskStatus,
  ApplicationStage,
  ExclusionReason,
  ClosedReason,
  ContractType,
  ResumeKind,
  ResumeSection,
  ResumeStatus,
  SalaryPeriod,
  SeniorityLevel,
  SuggestionDecision,
  TailoringStatus,
  WorkModel,
} from '../generated/prisma/enums';

describe('enums compartilhados', () => {
  it.each([
    ['SeniorityLevel', SeniorityLevel, seniorityLevelSchema.options],
    ['WorkModel', WorkModel, workModelSchema.options],
    ['ContractType', ContractType, contractTypeSchema.options],
    ['SalaryPeriod', SalaryPeriod, salaryPeriodSchema.options],
    ['ApplicationStage', ApplicationStage, applicationStageSchema.options],
    ['ClosedReason', ClosedReason, closedReasonSchema.options],
    ['AgendaEventKind', AgendaEventKind, agendaEventKindSchema.options],
    ['AiTaskStatus', AiTaskStatus, aiTaskStatusSchema.options],
    ['ExclusionReason', ExclusionReason, exclusionReasonSchema.options],
    ['ResumeKind', ResumeKind, resumeKindSchema.options],
    ['ResumeStatus', ResumeStatus, resumeStatusSchema.options],
    ['ResumeSection', ResumeSection, resumeSectionSchema.options],
    ['TailoringStatus', TailoringStatus, tailoringStatusSchema.options],
    ['SuggestionDecision', SuggestionDecision, suggestionDecisionSchema.options],
  ])('%s do Prisma é igual ao schema Zod', (_name, prismaEnum, zodOptions) => {
    expect(Object.values(prismaEnum)).toEqual(zodOptions);
  });
});
