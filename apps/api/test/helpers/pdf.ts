/**
 * Gera um PDF mínimo e válido, uma linha de texto por item. Evita versionar
 * binários e depender de uma biblioteca só para os testes.
 */
export function createPdf(lines: string[], pageCount = 1): Buffer {
  const escape = (text: string) => text.replace(/[\\()]/g, '\\$&');
  const stream = `BT /F1 11 Tf 14 TL 40 750 Td ${lines
    .map((line) => `(${escape(line)}) Tj T*`)
    .join(' ')} ET`;

  const FONT = 3;
  const CONTENT = 4;
  const firstPage = 5;
  const pageIds = Array.from({ length: pageCount }, (_, index) => firstPage + index);

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pageCount} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    ...pageIds.map(
      () =>
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${CONTENT} 0 R ` +
        `/Resources << /Font << /F1 ${FONT} 0 R >> >> >>`,
    ),
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const offset = Buffer.byteLength(pdf, 'latin1');
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });

  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  return Buffer.from(pdf, 'latin1');
}
