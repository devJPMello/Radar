import type { ApplicationStage } from '@radar/shared';

import {
  type ApplicationHistory,
  reachedLevel,
  summarizeApplications,
  weekStart,
} from './application-insights';
import { topSkills } from './top-skills';

// Um domingo, para conferir a virada de semana.
const now = new Date('2026-11-29T12:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

/** Uma candidatura descrita pelas etapas por que passou: [etapa, há quantos dias]. */
function history(...steps: [ApplicationStage, number][]): ApplicationHistory {
  const events = steps.map(([toStage, days]) => ({ toStage, occurredAt: daysAgo(days) }));
  const last = events.at(-1)!;
  const sent = steps.find(([stage]) => stage !== 'SAVED' && stage !== 'CLOSED');
  return {
    stage: last.toStage,
    stageChangedAt: last.occurredAt,
    followedUpAt: null,
    appliedAt: last.toStage === 'SAVED' || !sent ? null : daysAgo(sent[1]),
    events,
  };
}

describe('reachedLevel', () => {
  it.each<[string, [ApplicationStage, number][], number]>([
    ['só salva', [['SAVED', 1]], 0],
    [
      'enviada e recusada',
      [
        ['APPLIED', 9],
        ['CLOSED', 1],
      ],
      1,
    ],
    [
      'em teste técnico',
      [
        ['APPLIED', 9],
        ['TECHNICAL_TEST', 1],
      ],
      2,
    ],
    [
      'com proposta',
      [
        ['APPLIED', 9],
        ['INTERVIEW', 5],
        ['OFFER', 1],
      ],
      3,
    ],
    [
      'arrastada por engano e devolvida',
      [
        ['APPLIED', 9],
        ['OFFER', 2],
        ['APPLIED', 1],
      ],
      1,
    ],
    [
      'encerrada sem envio',
      [
        ['SAVED', 3],
        ['CLOSED', 1],
      ],
      0,
    ],
  ])('candidatura %s chega ao degrau %#', (_name, steps, expected) => {
    expect(reachedLevel(history(...steps))).toBe(expected);
  });
});

describe('weekStart', () => {
  it.each([
    ['2026-11-23T00:00:00Z', '2026-11-23'],
    ['2026-11-29T23:59:59Z', '2026-11-23'],
    ['2026-11-30T00:00:00Z', '2026-11-30'],
  ])('%s pertence à semana de %s', (date, monday) => {
    expect(weekStart(new Date(date))).toBe(monday);
  });
});

describe('summarizeApplications', () => {
  const summary = summarizeApplications(
    [
      history(['SAVED', 2]),
      history(['APPLIED', 20]),
      history(['SAVED', 30], ['APPLIED', 25], ['INTERVIEW', 21], ['CLOSED', 10]),
      history(['APPLIED', 12], ['TECHNICAL_TEST', 2]),
      history(['APPLIED', 1]),
    ],
    now,
  );

  it('monta o funil', () => {
    expect(summary.funnel).toEqual([
      { step: 'SAVED', count: 5 },
      { step: 'APPLIED', count: 4 },
      { step: 'IN_PROCESS', count: 2 },
      { step: 'OFFER', count: 0 },
    ]);
  });

  it('conta por etapa atual, inclusive as vazias', () => {
    expect(summary.byStage.map((s) => s.count)).toEqual([1, 2, 0, 1, 0, 1]);
  });

  it('calcula avanço, tempo e follow-ups', () => {
    expect(summary.advanceRate).toBe(0.5);
    // 4 e 10 dias até a primeira entrevista ou teste.
    expect(summary.medianDaysToAdvance).toBe(7);
    expect(summary.awaitingFollowUp).toBe(1);
  });

  it('agrupa os envios por semana, com as semanas vazias', () => {
    expect(summary.weekly).toHaveLength(8);
    expect(summary.weekly.at(-1)).toEqual({ weekStart: '2026-11-23', count: 1 });
    expect(summary.weekly.reduce((sum, week) => sum + week.count, 0)).toBe(4);
  });

  it('não inventa taxas sem dados', () => {
    expect(summarizeApplications([], now)).toMatchObject({
      total: 0,
      advanceRate: null,
      medianDaysToAdvance: null,
    });
  });
});

describe('topSkills', () => {
  it('conta vagas, junta grafias e ordena', () => {
    const result = topSkills(
      [['Node.js', 'Docker'], ['NodeJS', 'node'], ['Node.js'], ['Docker'], ['AWS']],
      2,
    );

    expect(result).toEqual([
      { skill: 'Node.js', count: 3 },
      { skill: 'Docker', count: 2 },
    ]);
  });
});
