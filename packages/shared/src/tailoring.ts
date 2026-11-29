import { z } from 'zod';

import { aiTaskStatusSchema, RESUME_LIMITS, resumeContentSchema, resumeKindSchema } from './resume';

/** Análise, ajuste e carta de apresentação para uma vaga. */

/** Abaixo disto, a tela recomenda ajustar o currículo para a vaga. */
export const LOW_RESUME_SCORE = 75;

export const resumeSectionSchema = z.enum(['SUMMARY', 'EXPERIENCE', 'PROJECTS', 'SKILLS']);
export type ResumeSection = z.infer<typeof resumeSectionSchema>;

export const tailoringStatusSchema = z.enum(['PENDING', 'READY', 'SAVED', 'FAILED']);
export type TailoringStatus = z.infer<typeof tailoringStatusSchema>;

export const suggestionDecisionSchema = z.enum(['PENDING', 'ACCEPTED', 'REJECTED']);
export type SuggestionDecision = z.infer<typeof suggestionDecisionSchema>;

export const resumeVersionRefSchema = z.object({
  id: z.uuid(),
  version: z.number().int(),
  kind: resumeKindSchema,
});
export type ResumeVersionRef = z.infer<typeof resumeVersionRefSchema>;

const score = z.number().int().min(0).max(100);

// ───────────────────────────────────── Análise ────────────────────────────────────

const requirementEvidenceSchema = z.object({
  requirement: z.string(),
  /** Trecho do currículo apontado pela IA como prova. */
  evidence: z.string(),
  /** Falso quando o trecho não foi encontrado no currículo. */
  verified: z.boolean(),
});

export const resumeAnalysisResultSchema = z.object({
  /** Requisitos atendidos. */
  met: z.array(requirementEvidenceSchema),
  /** A pessoa tem, mas o currículo não mostra bem. */
  weaklyShown: z.array(requirementEvidenceSchema.extend({ advice: z.string() })),
  /** Lacunas: nunca são adicionadas ao currículo. */
  missing: z.array(z.string()),
  /** Termos da vaga ausentes do texto do currículo, pensando em ATS. */
  missingKeywords: z.array(z.string()),
  suggestions: z.array(z.object({ section: resumeSectionSchema, text: z.string() })),
});
export type ResumeAnalysisResult = z.infer<typeof resumeAnalysisResultSchema>;

export const resumeAnalysisSchema = z.object({
  id: z.uuid(),
  jobId: z.uuid(),
  resumeVersion: resumeVersionRefSchema,
  status: aiTaskStatusSchema,
  /** Nota do currículo para a vaga, independente do score do feed. */
  score: score.nullable(),
  result: resumeAnalysisResultSchema.nullable(),
  /** Código do motivo quando `status` é FAILED. */
  failureReason: z.string().nullable(),
  updatedAt: z.iso.datetime(),
});
export type ResumeAnalysis = z.infer<typeof resumeAnalysisSchema>;

export const resumeAnalysisStateSchema = z.object({
  aiAvailable: z.boolean(),
  /** Versão analisada: a pedida ou o currículo base vigente. Nula sem currículo. */
  resumeVersion: resumeVersionRefSchema.nullable(),
  analysis: resumeAnalysisSchema.nullable(),
});
export type ResumeAnalysisState = z.infer<typeof resumeAnalysisStateSchema>;

/** Sem versão, vale o currículo base vigente. */
export const resumeVersionChoiceSchema = z.strictObject({ resumeVersionId: z.uuid().optional() });
export type ResumeVersionChoice = z.infer<typeof resumeVersionChoiceSchema>;

// ────────────────────────────────────── Ajuste ────────────────────────────────────

/** Por que um texto foi barrado pela verificação de entidades. */
export const violationKindSchema = z.enum([
  'TECHNOLOGY',
  'NUMBER',
  'CLAIM',
  'NAME',
  'COMPANY',
  'ROLE',
  'DATE',
  'EDUCATION',
  'CERTIFICATION',
  'STRUCTURE',
]);
export type ViolationKind = z.infer<typeof violationKindSchema>;

export const violationSchema = z.object({
  kind: violationKindSchema,
  /** O item que não existe no currículo base. */
  value: z.string(),
});
export type Violation = z.infer<typeof violationSchema>;

/** Um texto (resumo, descrição) ou uma lista (destaques, habilidades, ordem). */
export const suggestionValueSchema = z.union([z.string(), z.array(z.string())]);
export type SuggestionValue = z.infer<typeof suggestionValueSchema>;

export const tailoringSuggestionSchema = z.object({
  id: z.uuid(),
  section: resumeSectionSchema,
  /** `summary`, `skills`, `projects`, `experiences.<id>.highlights`… */
  targetPath: z.string(),
  original: suggestionValueSchema.nullable(),
  suggested: suggestionValueSchema,
  /** Texto reescrito por quem usa; substitui o sugerido. */
  edited: suggestionValueSchema.nullable(),
  rationale: z.string().nullable(),
  /** Referem-se ao texto que valeria hoje: o editado ou o sugerido. */
  violations: z.array(violationSchema),
  isBlocked: z.boolean(),
  decision: suggestionDecisionSchema,
});
export type TailoringSuggestion = z.infer<typeof tailoringSuggestionSchema>;

export const tailoringSummarySchema = z.object({
  id: z.uuid(),
  status: tailoringStatusSchema,
  failureReason: z.string().nullable(),
  baseVersion: resumeVersionRefSchema,
  /** A versão ajustada, depois de salva. */
  resultVersion: resumeVersionRefSchema.nullable(),
  scoreBefore: score.nullable(),
  scoreAfter: score.nullable(),
  /** Situação da nova análise, depois de salva. */
  afterStatus: aiTaskStatusSchema.nullable(),
  createdAt: z.iso.datetime(),
});
export type TailoringSummary = z.infer<typeof tailoringSummarySchema>;

export const tailoringSchema = tailoringSummarySchema.extend({
  job: z.object({ id: z.uuid(), title: z.string(), company: z.string().nullable() }),
  baseContent: resumeContentSchema,
  suggestions: z.array(tailoringSuggestionSchema),
  /** Requisitos que a pessoa não tem, segundo a análise da versão base. */
  gaps: z.array(z.string()),
  /** Verdadeiro se o texto da vaga mudou depois do ajuste. */
  isOutdated: z.boolean(),
  /** Cartão da vaga no quadro, se houver. */
  applicationId: z.uuid().nullable(),
});
export type Tailoring = z.infer<typeof tailoringSchema>;

export const tailoringListSchema = z.object({ items: z.array(tailoringSummarySchema) });
export type TailoringList = z.infer<typeof tailoringListSchema>;

const editedText = z.string().trim().min(1).max(RESUME_LIMITS.longText);

export const updateSuggestionSchema = z
  .strictObject({
    decision: suggestionDecisionSchema.optional(),
    /** `null` volta ao texto sugerido. */
    edited: z
      .union([editedText, z.array(editedText).min(1).max(RESUME_LIMITS.skills)])
      .nullable()
      .optional(),
  })
  .refine((input) => input.decision !== undefined || input.edited !== undefined, {
    message: 'Informe a decisão ou o texto',
  });
export type UpdateSuggestionInput = z.infer<typeof updateSuggestionSchema>;

// ─────────────────────────────── Carta de apresentação ────────────────────────────

export const coverLetterSchema = z.object({
  id: z.uuid(),
  jobId: z.uuid(),
  resumeVersion: resumeVersionRefSchema,
  content: z.string(),
  /** Itens inventados pela IA; as frases que os continham foram removidas. */
  violations: z.array(violationSchema),
  createdAt: z.iso.datetime(),
});
export type CoverLetter = z.infer<typeof coverLetterSchema>;

export const coverLetterStateSchema = z.object({
  aiAvailable: z.boolean(),
  coverLetter: coverLetterSchema.nullable(),
});
export type CoverLetterState = z.infer<typeof coverLetterStateSchema>;
