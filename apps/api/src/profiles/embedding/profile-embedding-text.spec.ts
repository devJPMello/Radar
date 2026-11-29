import type { Preferences } from '@radar/shared';

import { extractionFixture } from '../../../test/fixtures/extraction';
import { toResumeContent } from '../../resumes/extraction/to-resume-content';
import { buildProfileEmbeddingText } from './profile-embedding-text';

const preferences: Preferences = {
  stack: ['React'],
  levels: ['JUNIOR'],
  workModels: ['REMOTE'],
  contractTypes: ['CLT'],
  acceptsEnglish: false,
  minSalary: 4_000,
};

describe('buildProfileEmbeddingText', () => {
  const text = buildProfileEmbeddingText(toResumeContent(extractionFixture), preferences);

  it('descreve preferências, habilidades e experiências', () => {
    expect(text).toContain('Nível procurado: júnior');
    expect(text).toContain('Modelo de trabalho: remoto');
    expect(text).toContain('Habilidades: TypeScript, React, Node.js');
    expect(text).toContain('Experiência como Estagiária de Desenvolvimento');
  });

  it.each([
    'Marina',
    'marina.teste@example.com',
    '90000-0000',
    'São Paulo',
    'github.com',
    'Empresa Fictícia',
    'Faculdade Exemplo',
  ])('não envia o dado pessoal "%s"', (value) => {
    expect(text).not.toContain(value);
  });
});
