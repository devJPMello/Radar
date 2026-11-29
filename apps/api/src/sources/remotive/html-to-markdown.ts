import TurndownService from 'turndown';

const SAFE_LINK = /^(https?:|mailto:)/i;

const turndown = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
});

turndown.remove(['script', 'style', 'iframe', 'noscript', 'form', 'button']);
// Imagens incluem pixels de rastreamento. `remove` não vale para elas.
turndown.addRule('noImages', { filter: 'img', replacement: () => '' });

// Links executáveis viram texto simples.
turndown.addRule('safeLinks', {
  filter: 'a',
  replacement: (content, node) => {
    const href = (node as { getAttribute(name: string): string | null }).getAttribute('href');
    if (!content.trim()) return '';
    return href && SAFE_LINK.test(href.trim()) ? `[${content}](${href.trim()})` : content;
  },
});

/** Armazenamos Markdown, nunca HTML de terceiros. */
export function htmlToMarkdown(html: string): string {
  return turndown
    .turndown(html)
    .replaceAll(' ', ' ')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
