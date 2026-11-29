import { createPdf } from '../../../test/helpers/pdf';
import { extractPdfText, looksLikePdf } from './pdf-text';

const lines = Array.from({ length: 6 }, (_, i) => `Linha ${i + 1} do curriculo de exemplo`);

describe('extractPdfText', () => {
  it('lê o texto preservando as linhas', async () => {
    const text = await extractPdfText(createPdf(lines));

    expect(text.split('\n')).toEqual(lines);
  });

  it('lê acentos', async () => {
    const text = await extractPdfText(createPdf(['Formação e experiência', ...lines]));

    expect(text).toContain('Formação e experiência');
  });

  it('não altera o buffer recebido', async () => {
    const file = createPdf(lines);
    const copy = Buffer.from(file);
    await extractPdfText(file);

    expect(file.equals(copy)).toBe(true);
  });

  it.each([
    ['um arquivo corrompido', Buffer.from('%PDF-1.4 lixo'), 'PDF_UNREADABLE'],
    ['um PDF sem texto', createPdf([]), 'PDF_WITHOUT_TEXT'],
    ['um PDF com páginas demais', createPdf(lines, 11), 'PDF_TOO_LONG'],
    [
      'um PDF com texto demais',
      createPdf(Array<string>(53).fill('x'.repeat(90)), 10),
      'PDF_TOO_LONG',
    ],
  ])('rejeita %s', async (_name, file, code) => {
    await expect(extractPdfText(file)).rejects.toMatchObject({ code });
  });
});

describe('looksLikePdf', () => {
  it('confere a assinatura do arquivo, não a extensão', () => {
    expect(looksLikePdf(createPdf(lines))).toBe(true);
    expect(looksLikePdf(Buffer.from('PK\u0003\u0004 documento do Word'))).toBe(false);
  });
});
