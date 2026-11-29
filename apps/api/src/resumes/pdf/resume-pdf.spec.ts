import { demoResume } from '../../../prisma/seed-data/demo-resume';
import { extractPdfText } from '../extraction/pdf-text';
import { renderResumePdf, toPrintable } from './resume-pdf';

describe('PDF do currículo', () => {
  it('tem texto selecionável, na ordem de leitura', async () => {
    const text = await extractPdfText(await renderResumePdf(demoResume));

    const positions = [
      'Alex Demonstração',
      'alex.demo@example.com',
      'RESUMO',
      'HABILIDADES',
      'EXPERIÊNCIA',
      'Estágio em Desenvolvimento Web — Estúdio Fictício',
      '03/2025 – 02/2026',
      'PROJETOS',
      'Subiu o ambiente local com Docker Compose.',
      'FORMAÇÃO',
      'IDIOMAS',
    ].map((part) => text.indexOf(part));

    expect(positions).not.toContain(-1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('não usa imagens', async () => {
    const file = await renderResumePdf(demoResume);

    expect(file.subarray(0, 5).toString()).toBe('%PDF-');
    // Imagens entram no PDF como XObject; "/ImageB" aparece mesmo sem nenhuma.
    expect(file.toString('latin1')).not.toMatch(/\/XObject|\/Subtype\s*\/Image/);
  });

  it('omite seções vazias e continua em outra página quando preciso', async () => {
    const long = {
      ...demoResume,
      projects: Array.from({ length: 20 }, (_, i) => ({
        ...demoResume.projects[0]!,
        id: `p${i}`,
        name: `Projeto ${i}`,
      })),
    };
    const text = await extractPdfText(await renderResumePdf(long));

    expect(text).not.toContain('CERTIFICAÇÕES');
    expect(text).toContain('Projeto 19');
    expect(text).toContain('IDIOMAS');
  });

  it('troca caracteres que a fonte não desenha', () => {
    expect(toPrintable('Reduziu → “melhor” 🚀 ≥ 2')).toBe('Reduziu -> “melhor”  >= 2');
  });
});
