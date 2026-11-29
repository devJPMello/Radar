import { extractionFixture } from '../../../test/fixtures/extraction';
import { toResumeContent } from './to-resume-content';

describe('toResumeContent', () => {
  it('numera os itens sem alterar as informações', () => {
    const content = toResumeContent(extractionFixture);

    expect(content.experiences).toEqual([{ id: 'exp-1', ...extractionFixture.experiences[0] }]);
    expect(content.projects[0]?.id).toBe('proj-1');
    expect(content.education[0]?.id).toBe('edu-1');
  });

  it('limpa espaços, repetições e campos vazios', () => {
    const content = toResumeContent({
      ...extractionFixture,
      summary: '   ',
      skills: [' React ', 'react', '', 'Node.js'],
    });

    expect(content.summary).toBeNull();
    expect(content.skills).toEqual(['React', 'Node.js']);
  });

  it('descarta itens que não podem ser identificados', () => {
    const [experience] = extractionFixture.experiences;
    const content = toResumeContent({
      ...extractionFixture,
      experiences: [{ ...experience!, company: null, role: '  ' }],
      certifications: [{ name: null, issuer: 'Alguém', date: null }],
    });

    expect(content.experiences).toEqual([]);
    expect(content.certifications).toEqual([]);
  });

  it('usa a empresa como título quando não há cargo, sem inventar um', () => {
    const [experience] = extractionFixture.experiences;
    const content = toResumeContent({
      ...extractionFixture,
      experiences: [{ ...experience!, role: null }],
    });

    expect(content.experiences[0]?.role).toBe('Empresa Fictícia');
  });

  it('remove links executáveis e corta textos longos', () => {
    const content = toResumeContent({
      ...extractionFixture,
      summary: 'a'.repeat(5_000),
      basics: {
        ...extractionFixture.basics,
        links: [{ label: 'x', url: 'javascript:alert(1)' }],
      },
    });

    expect(content.basics.links).toEqual([]);
    expect(content.summary).toHaveLength(3_000);
  });
});
