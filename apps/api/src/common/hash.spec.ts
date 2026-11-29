import { contentHash } from './hash';

describe('contentHash', () => {
  it('ignora a ordem das chaves, inclusive aninhadas', () => {
    expect(contentHash({ a: 1, b: [{ c: 2, d: 3 }] })).toBe(
      contentHash({ b: [{ d: 3, c: 2 }], a: 1 }),
    );
  });

  it('considera a ordem das listas', () => {
    expect(contentHash(['a', 'b'])).not.toBe(contentHash(['b', 'a']));
  });
});
