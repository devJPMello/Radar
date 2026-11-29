import { describe, expect, it } from 'vitest';

import { card } from '../../test/fixtures';
import { column, columnId, dropTarget, moveCard } from './board-moves';

const cards = [
  card({ id: 'a', stage: 'SAVED', position: 0 }),
  card({ id: 'b', stage: 'SAVED', position: 1 }),
  card({ id: 'c', stage: 'SAVED', position: 2 }),
  card({ id: 'd', stage: 'APPLIED', position: 0 }),
];

const ids = (list: typeof cards, stage: 'SAVED' | 'APPLIED' | 'OFFER') =>
  column(list, stage).map((item) => `${item.id}:${item.position}`);

describe('moveCard', () => {
  it('reordena dentro da coluna', () => {
    const result = moveCard(cards, 'c', { stage: 'SAVED', position: 0 });

    expect(ids(result, 'SAVED')).toEqual(['c:0', 'a:1', 'b:2']);
  });

  it('move entre colunas e fecha o buraco na origem', () => {
    const result = moveCard(cards, 'a', { stage: 'APPLIED', position: 1 });

    expect(ids(result, 'APPLIED')).toEqual(['d:0', 'a:1']);
    expect(ids(result, 'SAVED')).toEqual(['b:0', 'c:1']);
  });

  it('não altera a lista original nem falha com cartão desconhecido', () => {
    moveCard(cards, 'a', { stage: 'OFFER', position: 9 });

    expect(ids(cards, 'SAVED')).toEqual(['a:0', 'b:1', 'c:2']);
    expect(moveCard(cards, 'z', { stage: 'OFFER', position: 0 })).toBe(cards);
  });
});

describe('dropTarget', () => {
  it('sobre um cartão, toma o lugar dele', () => {
    expect(dropTarget(cards, 'b')).toEqual({ stage: 'SAVED', position: 1 });
  });

  it('sobre uma coluna, vai para o fim', () => {
    expect(dropTarget(cards, columnId('APPLIED'))).toEqual({ stage: 'APPLIED', position: 1 });
    expect(dropTarget(cards, columnId('OFFER'))).toEqual({ stage: 'OFFER', position: 0 });
  });

  it('ignora alvos desconhecidos', () => {
    expect(dropTarget(cards, 'column:NADA')).toBeNull();
    expect(dropTarget(cards, 'z')).toBeNull();
  });
});
