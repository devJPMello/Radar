import { extractText, getDocumentProxy } from 'unpdf';

export const PDF_LIMITS = {
  maxPages: 10,
  /** Abaixo disso, provavelmente é um PDF só com imagens. */
  minCharacters: 100,
  maxCharacters: 40_000,
} as const;

export type PdfProblem = 'PDF_UNREADABLE' | 'PDF_WITHOUT_TEXT' | 'PDF_TOO_LONG';

export class PdfError extends Error {
  constructor(readonly code: PdfProblem) {
    super(code);
    this.name = 'PdfError';
  }
}

export function looksLikePdf(file: Buffer): boolean {
  return file.subarray(0, 5).toString('latin1') === '%PDF-';
}

export async function extractPdfText(file: Buffer): Promise<string> {
  let pages: string[];
  let document: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  try {
    // Cópia: a biblioteca assume a posse do buffer que recebe.
    document = await getDocumentProxy(new Uint8Array(file), { verbosity: 0 });
    if (document.numPages > PDF_LIMITS.maxPages) throw new PdfError('PDF_TOO_LONG');
    ({ text: pages } = await extractText(document, { mergePages: false }));
  } catch (error) {
    if (error instanceof PdfError) throw error;
    // Arquivo corrompido ou protegido por senha.
    throw new PdfError('PDF_UNREADABLE');
  } finally {
    // Libera a memória do documento: o servidor processa muitos ao longo da vida.
    await document?.loadingTask.destroy();
  }

  // O PostgreSQL não aceita o caractere nulo em colunas de texto.
  const text = pages.join('\n').replaceAll('\u0000', '').trim();
  if (text.length < PDF_LIMITS.minCharacters) throw new PdfError('PDF_WITHOUT_TEXT');
  if (text.length > PDF_LIMITS.maxCharacters) throw new PdfError('PDF_TOO_LONG');
  return text;
}
