import { canonicalizeUrl, parseGithubIssueUrl } from './url';

describe('canonicalizeUrl', () => {
  it('remove rastreadores, âncora e barra final e ordena os parâmetros', () => {
    expect(
      canonicalizeUrl('HTTPS://Example.com:443/vaga/?utm_source=x&b=2&a=1&fbclid=y#topo'),
    ).toBe('https://example.com/vaga?a=1&b=2');
  });

  it('descarta credenciais embutidas', () => {
    expect(canonicalizeUrl('https://user:pass@example.com/')).toBe('https://example.com/');
  });
});

describe('parseGithubIssueUrl', () => {
  it('reconhece o link de uma issue', () => {
    expect(parseGithubIssueUrl('https://github.com/org/repo/issues/12')).toEqual({
      repository: 'org/repo',
      number: 12,
    });
  });

  it.each([
    'https://github.com/org/repo/pull/12',
    'https://github.com.evil.example/org/repo/issues/12',
    'https://example.com/org/repo/issues/12',
  ])('ignora %s', (url) => {
    expect(parseGithubIssueUrl(url)).toBeNull();
  });
});
