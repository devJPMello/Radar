import {
  RESUME_LIMITS,
  type ResumeContent,
  resumeContentSchema,
  type ResumeSection,
  type SuggestionValue,
  uniqueStrings,
  type Violation,
} from '@radar/shared';

import { contentHash } from '../../common/hash';
import type { Verifier } from '../integrity/verify-resume';
import type { TailoringOutput } from './tailoring.schema';

/** Um trecho do currículo que uma sugestão pode alterar. */
export type Target =
  | { field: 'summary' }
  | { field: 'skills' }
  | { field: 'projectOrder' }
  | { field: 'experienceHighlights'; id: string }
  | { field: 'projectDescription'; id: string }
  | { field: 'projectHighlights'; id: string };

export interface Proposal {
  section: ResumeSection;
  targetPath: string;
  original: SuggestionValue | null;
  suggested: SuggestionValue;
  rationale: string | null;
}

export function parseTarget(path: string): Target | null {
  if (path === 'summary') return { field: 'summary' };
  if (path === 'skills') return { field: 'skills' };
  if (path === 'projects') return { field: 'projectOrder' };

  const experience = /^experiences\.(.+)\.highlights$/.exec(path);
  if (experience) return { field: 'experienceHighlights', id: experience[1]! };

  const project = /^projects\.(.+)\.(description|highlights)$/.exec(path);
  if (!project) return null;
  return {
    field: project[2] === 'description' ? 'projectDescription' : 'projectHighlights',
    id: project[1]!,
  };
}

const isTextList = (value: SuggestionValue, maxItems: number, maxLength: number) =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.length <= maxItems &&
  value.every((item) => item.trim() && item.length <= maxLength);

const isText = (value: SuggestionValue) =>
  typeof value === 'string' && !!value.trim() && value.length <= RESUME_LIMITS.longText;

/** O valor cabe no campo? Formato e limites, não conteúdo. */
export function fitsTarget(base: ResumeContent, path: string, value: SuggestionValue): boolean {
  const target = parseTarget(path);
  switch (target?.field) {
    case 'summary':
      return isText(value);
    case 'skills':
      return isTextList(value, RESUME_LIMITS.skills, RESUME_LIMITS.skill);
    case 'projectOrder': {
      // Reordenar é permutar: nada entra, nada sai.
      const ids = base.projects.map((project) => project.id).sort();
      return Array.isArray(value) && contentHash([...value].sort()) === contentHash(ids);
    }
    case 'experienceHighlights':
      return (
        base.experiences.some((e) => e.id === target.id) &&
        isTextList(value, RESUME_LIMITS.highlights, RESUME_LIMITS.highlight)
      );
    case 'projectDescription':
      return base.projects.some((p) => p.id === target.id) && isText(value);
    case 'projectHighlights':
      return (
        base.projects.some((p) => p.id === target.id) &&
        isTextList(value, RESUME_LIMITS.highlights, RESUME_LIMITS.highlight)
      );
    default:
      return false;
  }
}

/** Verifica um valor proposto contra o trecho do currículo que ele substitui. */
export function checkSuggestion(
  verifier: Verifier,
  path: string,
  value: SuggestionValue,
): Violation[] {
  const target = parseTarget(path);
  const texts = [value].flat();

  switch (target?.field) {
    case 'summary':
      return verifier.text(texts.join('\n'));
    case 'skills':
      return verifier.skills(texts);
    case 'experienceHighlights':
      return verifier.experienceTexts(target.id, texts);
    case 'projectDescription':
    case 'projectHighlights':
      return verifier.projectTexts(target.id, texts);
    case 'projectOrder':
      return [];
    default:
      return [{ kind: 'STRUCTURE', value: path }];
  }
}

/**
 * Converte a resposta da IA em sugestões independentes. O que não altera nada,
 * aponta para um item inexistente ou não cabe no campo é descartado.
 */
export function toProposals(base: ResumeContent, output: TailoringOutput): Proposal[] {
  const proposals: Proposal[] = [];
  const seen = new Set<string>();
  const propose = (
    section: ResumeSection,
    targetPath: string,
    original: SuggestionValue | null,
    suggested: SuggestionValue,
    rationale: string,
  ) => {
    const value = Array.isArray(suggested)
      ? suggested.map((item) => item.trim()).filter(Boolean)
      : suggested.trim();
    if (seen.has(targetPath) || !fitsTarget(base, targetPath, value)) return;
    if (contentHash(value) === contentHash(original ?? '')) return;
    seen.add(targetPath);
    proposals.push({
      section,
      targetPath,
      original,
      suggested: value,
      rationale: rationale.trim() || null,
    });
  };

  if (output.summary) {
    propose('SUMMARY', 'summary', base.summary, output.summary.text, output.summary.rationale);
  }
  if (output.skills) {
    const items = uniqueStrings(output.skills.items.map((item) => item.trim()));
    propose('SKILLS', 'skills', base.skills, items, output.skills.rationale);
  }
  for (const change of output.experiences) {
    const original = base.experiences.find((e) => e.id === change.id);
    if (!original) continue;
    const path = `experiences.${change.id}.highlights`;
    propose('EXPERIENCE', path, original.highlights, change.highlights, change.rationale);
  }
  for (const change of output.projects) {
    const original = base.projects.find((p) => p.id === change.id);
    if (!original) continue;
    const prefix = `projects.${change.id}`;
    if (change.description !== null) {
      const path = `${prefix}.description`;
      propose('PROJECTS', path, original.description, change.description, change.rationale);
    }
    const path = `${prefix}.highlights`;
    propose('PROJECTS', path, original.highlights, change.highlights, change.rationale);
  }
  if (output.projectOrder) {
    const ids = base.projects.map((project) => project.id);
    const { ids: suggested, rationale } = output.projectOrder;
    propose('PROJECTS', 'projects', ids, suggested, rationale);
  }
  return proposals;
}

/** Monta a versão ajustada: o currículo base com as mudanças aceitas. */
export function applyChanges(
  base: ResumeContent,
  changes: { targetPath: string; value: SuggestionValue }[],
): ResumeContent {
  const result = structuredClone(base);
  let order: string[] | undefined;

  for (const { targetPath, value } of changes) {
    const target = parseTarget(targetPath);
    if (!target || !fitsTarget(base, targetPath, value)) {
      throw new Error(`Sugestão inaplicável: ${targetPath}`);
    }
    const list = [value].flat();

    if (target.field === 'summary') result.summary = list[0]!;
    else if (target.field === 'skills') result.skills = list;
    else if (target.field === 'projectOrder') order = list;
    else if (target.field === 'experienceHighlights') {
      result.experiences.find((e) => e.id === target.id)!.highlights = list;
    } else {
      const project = result.projects.find((p) => p.id === target.id)!;
      if (target.field === 'projectDescription') project.description = list[0]!;
      else project.highlights = list;
    }
  }
  if (order) {
    result.projects = order.map((id) => result.projects.find((project) => project.id === id)!);
  }
  return resumeContentSchema.parse(result);
}
