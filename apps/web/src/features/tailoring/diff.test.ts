import { describe, expect, it } from 'vitest';

import { diffWords, type Segment } from './diff';

const changed = (segments: Segment[]) =>
  segments.filter((segment) => segment.changed).map((segment) => segment.text);
const rebuild = (segments: Segment[]) => segments.map((segment) => segment.text).join('');

describe('diffWords', () => {
  const before = 'Criou telas em React consumindo uma API REST.';
  const after = 'Desenvolveu interfaces em React consumindo uma API REST.';
  const [left, right] = diffWords(before, after);

  it('destaca o que saiu e o que entrou', () => {
    expect(changed(left)).toEqual(['Criou telas']);
    expect(changed(right)).toEqual(['Desenvolveu interfaces']);
  });

  it('preserva o texto, inclusive quebras de linha', () => {
    const [a, b] = diffWords('um\ndois  três', 'um\ntrês');
    expect(rebuild(a)).toBe('um\ndois  três');
    expect(rebuild(b)).toBe('um\ntrês');
    expect(changed(a)).toEqual(['dois']);
    expect(changed(b)).toEqual([]);
  });

  it('textos iguais não têm destaque; texto novo é todo destacado', () => {
    expect(changed(diffWords('igual', 'igual')[1])).toEqual([]);
    expect(diffWords('', 'novo texto')).toEqual([[], [{ text: 'novo texto', changed: true }]]);
  });
});
