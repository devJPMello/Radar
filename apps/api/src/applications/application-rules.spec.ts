import { followUpSuggestion, insertAt, stageChange } from './application-rules';

const now = new Date('2026-11-29T12:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

describe('followUpSuggestion', () => {
  const applied = (days: number, followedUp: number | null = null) =>
    followUpSuggestion(
      {
        stage: 'APPLIED',
        stageChangedAt: daysAgo(days),
        followedUpAt: followedUp === null ? null : daysAgo(followedUp),
      },
      now,
    );

  it.each([
    [14, null],
    [15, { daysWaiting: 15 }],
    [40, { daysWaiting: 40 }],
  ])('parada há %i dias: %p', (days, expected) => {
    expect(applied(days)).toEqual(expected);
  });

  it('recomeça a contar depois de um follow-up', () => {
    expect(applied(40, 3)).toBeNull();
    expect(applied(40, 16)).toEqual({ daysWaiting: 16 });
  });

  it.each(['SAVED', 'INTERVIEW', 'TECHNICAL_TEST', 'OFFER', 'CLOSED'] as const)(
    'não sugere nada em %s',
    (stage) => {
      const input = { stage, stageChangedAt: daysAgo(60), followedUpAt: null };
      expect(followUpSuggestion(input, now)).toBeNull();
    },
  );
});

describe('stageChange', () => {
  const sentAt = daysAgo(10);

  it('registra o envio na primeira vez que a candidatura é enviada', () => {
    expect(stageChange({ appliedAt: null }, 'APPLIED', now).appliedAt).toBe(now);
    expect(stageChange({ appliedAt: null }, 'INTERVIEW', now).appliedAt).toBe(now);
    expect(stageChange({ appliedAt: sentAt }, 'OFFER', now).appliedAt).toBe(sentAt);
  });

  it('desfaz o envio ao voltar para "salva"', () => {
    expect(stageChange({ appliedAt: sentAt }, 'SAVED', now).appliedAt).toBeNull();
  });

  it('não inventa envio ao encerrar uma vaga só salva', () => {
    expect(stageChange({ appliedAt: null }, 'CLOSED', now).appliedAt).toBeNull();
  });

  it('só mantém o motivo de encerramento em "encerrada"', () => {
    expect(stageChange({ appliedAt: sentAt }, 'CLOSED', now)).not.toHaveProperty('closedReason');
    expect(stageChange({ appliedAt: sentAt }, 'INTERVIEW', now)).toMatchObject({
      closedReason: null,
      followedUpAt: null,
      stageChangedAt: now,
    });
  });
});

describe('insertAt', () => {
  it.each([
    [0, ['x', 'a', 'b']],
    [1, ['a', 'x', 'b']],
    [99, ['a', 'b', 'x']],
    [-1, ['x', 'a', 'b']],
  ])('insere na posição %i', (position, expected) => {
    expect(insertAt(['a', 'b'], 'x', position)).toEqual(expected);
  });

  it('move um cartão dentro da própria coluna', () => {
    expect(insertAt(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a']);
    expect(insertAt(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
  });
});
