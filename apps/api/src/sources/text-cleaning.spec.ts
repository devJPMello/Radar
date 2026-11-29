import { cleanMarkdown } from './github/clean-markdown';
import { htmlToMarkdown } from './remotive/html-to-markdown';

describe('cleanMarkdown', () => {
  it('remove comentários de template e HTML', () => {
    const body = '<!-- preencha -->\r\n## Vaga<br/><div align="center">Texto</div>\n\n\n\nFim';

    expect(cleanMarkdown(body)).toBe('## Vaga\nTexto\n\nFim');
  });

  it('remove scripts com o conteúdo, inclusive os não fechados', () => {
    expect(cleanMarkdown('a<script>alert(1)</script>b<script>alert(2)')).toBe('ab');
  });

  it('preserva trechos de código que parecem tags', () => {
    expect(cleanMarkdown('Experiência com List<T> e a < b')).toBe(
      'Experiência com List<T> e a < b',
    );
  });
});

describe('htmlToMarkdown', () => {
  it('converte a estrutura em Markdown', () => {
    const html = '<h2>About</h2><p>We use <strong>React</strong>.</p><ul><li>Remote</li></ul>';

    expect(htmlToMarkdown(html)).toBe('## About\n\nWe use **React**.\n\n-   Remote');
  });

  it('descarta rastreadores, scripts e links executáveis', () => {
    const html =
      '<p><a href="javascript:alert(1)">clique</a> <a href="https://example.com">site</a></p>' +
      '<img src="https://tracker.example/pixel.gif"><script>alert(1)</script>';

    expect(htmlToMarkdown(html)).toBe('clique [site](https://example.com)');
  });
});
