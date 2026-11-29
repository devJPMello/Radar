import type { ResumeContent } from '@radar/shared';
import PDFDocument from 'pdfkit';

/**
 * PDF pensado para triagem automática (ATS): uma coluna, texto corrido na ordem
 * de leitura, fontes padrão, sem tabelas, imagens, cabeçalho ou rodapé.
 */

const MARGIN = 54;
const BULLET_INDENT = 10;
const FONT = { regular: 'Helvetica', bold: 'Helvetica-Bold' };
const SIZE = { name: 18, heading: 12, title: 10.5, body: 10 };

/** Caracteres além do Latin-1 que as fontes padrão do PDF também desenham. */
const EXTRA = new Set('–—‘’‚“”„†‡•…‰‹›€™ŒœŠšŸŽžƒˆ˜');
const REPLACEMENTS: Record<string, string> = { '→': '->', '←': '<-', '≥': '>=', '≤': '<=' };

/** Troca o que a fonte não tem, em vez de imprimir símbolos errados. */
export function toPrintable(text: string): string {
  return Array.from(text.normalize('NFC'), (char) => {
    const code = char.codePointAt(0)!;
    if (code === 9 || code === 10) return ' ';
    if ((code >= 32 && code < 127) || (code >= 160 && code < 256) || EXTRA.has(char)) return char;
    return REPLACEMENTS[char] ?? '';
  }).join('');
}

/** "2025-03" vira "03/2025". */
const formatDate = (date: string) => date.split('-').reverse().join('/');

function formatPeriod(start: string | null, end: string | null, isCurrent = false): string {
  const last = isCurrent ? 'atual' : end && formatDate(end);
  return [start && formatDate(start), last].filter(Boolean).join(' – ');
}

const joined = (parts: (string | null | undefined)[], separator = ' · ') =>
  parts.filter(Boolean).join(separator);

export function renderResumePdf(content: ResumeContent): Promise<Buffer> {
  const { basics } = content;
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    lang: 'pt-BR',
    displayTitle: true,
    info: { Title: toPrintable(joined(['Currículo', basics.name], ' - ')) },
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const width = doc.page.width - MARGIN * 2;

  const line = (text: string, size = SIZE.body, font = FONT.regular) => {
    if (!text) return;
    doc.font(font).fontSize(size).text(toPrintable(text), MARGIN, doc.y, { width, lineGap: 1.5 });
  };
  const bullet = (text: string) => {
    doc
      .font(FONT.regular)
      .fontSize(SIZE.body)
      .text(`• ${toPrintable(text)}`, MARGIN + BULLET_INDENT, doc.y, {
        width: width - BULLET_INDENT,
        indent: -BULLET_INDENT / 1.4,
        lineGap: 1.5,
      });
  };
  const section = <T>(heading: string, items: T[], draw: (item: T) => void) => {
    if (!items.length) return;
    doc.moveDown(0.8);
    // Um título nunca fica sozinho no fim da página.
    if (doc.y > doc.page.height - MARGIN - 60) doc.addPage();
    line(heading.toUpperCase(), SIZE.heading, FONT.bold);
    doc.moveDown(0.3);
    items.forEach((item, index) => {
      if (index > 0) doc.moveDown(0.4);
      draw(item);
    });
  };

  line(basics.name ?? '', SIZE.name, FONT.bold);
  line(basics.headline ?? '', SIZE.title);
  line(joined([basics.email, basics.phone, basics.location]));
  for (const link of basics.links) line(`${link.label}: ${link.url}`);

  section('Resumo', content.summary ? [content.summary] : [], (summary) => line(summary));
  section('Habilidades', content.skills.length ? [content.skills] : [], (skills) =>
    line(skills.join(', ')),
  );
  section('Experiência', content.experiences, (item) => {
    line(joined([item.role, item.company], ' — '), SIZE.title, FONT.bold);
    line(joined([formatPeriod(item.startDate, item.endDate, item.isCurrent), item.location]));
    item.highlights.forEach(bullet);
    if (item.technologies.length) line(`Tecnologias: ${item.technologies.join(', ')}`);
  });
  section('Projetos', content.projects, (item) => {
    line(item.name, SIZE.title, FONT.bold);
    line(item.url ?? '');
    line(item.description ?? '');
    item.highlights.forEach(bullet);
    if (item.technologies.length) line(`Tecnologias: ${item.technologies.join(', ')}`);
  });
  section('Formação', content.education, (item) => {
    line(joined([item.degree, item.field], ' em '), SIZE.title, FONT.bold);
    line(joined([item.institution, formatPeriod(item.startDate, item.endDate)]));
  });
  section('Certificações', content.certifications, (item) =>
    line(joined([item.name, item.issuer, item.date && formatDate(item.date)])),
  );
  section('Idiomas', content.languages, (item) => line(joined([item.name, item.level], ': ')));

  doc.end();
  return done;
}
