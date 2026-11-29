import { isDuplicate } from './is-duplicate';
import { textSimilarity } from './similarity';
import { normalizeCompany, normalizeTitle } from './text-normalization';

const description = `Buscamos uma pessoa desenvolvedora para construir APIs em Node.js e
TypeScript, escrever testes automatizados, revisar código e acompanhar o produto em produção.
Requisitos: PostgreSQL, Git, Docker e boa comunicação com o time.`;

describe('normalizeTitle', () => {
  it.each([
    ['[Remoto] Desenvolvedor(a) Back-end Júnior', 'desenvolvedor backend junior'],
    ['Dev Back End Jr.', 'desenvolvedor backend junior'],
    ['Desenvolvedora BACKEND JR', 'desenvolvedor backend junior'],
    ['Full-Stack Developer (React) (Remoto)', 'fullstack desenvolvedor react'],
    ['Desenvolvedor/a Front end Pl', 'desenvolvedor frontend pleno'],
    ['Engenheiro C++ / C# / .NET', 'engenheiro c++ c# .net'],
  ])('"%s" vira "%s"', (title, expected) => {
    expect(normalizeTitle(title)).toBe(expected);
  });

  it('mantém a tecnologia escrita entre parênteses', () => {
    expect(normalizeTitle('Dev (Java)')).not.toBe(normalizeTitle('Dev (Python)'));
  });

  it('mantém o nível, que diferencia as vagas', () => {
    expect(normalizeTitle('Dev Java Júnior')).not.toBe(normalizeTitle('Dev Java Pleno'));
  });
});

describe('normalizeCompany', () => {
  it.each([
    ['Acme Tecnologia Ltda.', 'acmetecnologia'],
    ['ACME Tecnologia S.A.', 'acmetecnologia'],
    ['Acme-Tecnologia, Inc', 'acmetecnologia'],
    ['Mesa Digital', 'mesadigital'],
  ])('"%s" vira "%s"', (company, expected) => {
    expect(normalizeCompany(company)).toBe(expected);
  });

  it('devolve nulo quando não há nome', () => {
    expect(normalizeCompany(null)).toBeNull();
    expect(normalizeCompany(' - ')).toBeNull();
  });
});

describe('textSimilarity', () => {
  it('ignora Markdown, links, acentos e caixa', () => {
    const markdown = `## Vaga\n\n**Construir** [APIs](https://example.com/a) em Node.js`;
    const plain = 'VAGA construir apis em node js';

    expect(textSimilarity(markdown, plain)).toBe(1);
  });

  it('é zero para textos sem relação ou vazios', () => {
    expect(textSimilarity(description, 'Vendedor para loja física de calçados')).toBe(0);
    expect(textSimilarity('', '')).toBe(0);
  });
});

describe('isDuplicate', () => {
  const job = {
    normalizedTitle: 'desenvolvedor backend junior',
    normalizedCompany: 'acme',
    description,
  };

  it('reconhece a mesma vaga com pequenas diferenças no texto', () => {
    const copy = { ...job, description: `${description}\nCandidate-se pelo link.` };

    expect(isDuplicate(job, copy)).toBe(true);
  });

  it.each([
    ['o título é outro', { normalizedTitle: 'desenvolvedor backend pleno' }],
    ['a empresa é outra', { normalizedCompany: 'outra' }],
    [
      'a descrição é outra',
      { description: 'Vaga para o time de dados: pipelines em Python, Airflow e Spark.' },
    ],
  ])('separa as vagas quando %s', (_name, change) => {
    expect(isDuplicate(job, { ...job, ...change })).toBe(false);
  });

  it('exige texto quase igual quando falta a empresa', () => {
    const half = description.slice(0, Math.floor(description.length * 0.7));
    const similar = { ...job, description: half };

    expect(isDuplicate(job, similar)).toBe(true);
    expect(isDuplicate(job, { ...similar, normalizedCompany: null })).toBe(false);
    expect(isDuplicate(job, { ...job, normalizedCompany: null })).toBe(true);
  });
});
