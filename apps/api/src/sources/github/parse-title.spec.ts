import { parseTitle } from './parse-title';

// Formatos observados nos repositórios, com empresas fictícias.
describe('parseTitle', () => {
  it.each([
    ['[Remoto] Angular Developer Pleno na DataExemplo', 'Angular Developer Pleno', 'DataExemplo'],
    ['[Remoto] Dev Back-end Júnior no Banco Exemplo', 'Dev Back-end Júnior', 'Banco Exemplo'],
    ['[Remoto] Software Engineer @ Acme', 'Software Engineer', 'Acme'],
    ['[Híbrido] Fullstack Python/React na Exemplo 🧡', 'Fullstack Python/React', 'Exemplo'],
    ['[Remoto] Dev java junior - AC9', 'Dev java junior', 'AC9'],
    [
      '[Remoto] Backend Pleno - White Label - Exemplo AI',
      'Backend Pleno - White Label',
      'Exemplo AI',
    ],
    ['[Remoto] Fullstack Developer - Exemplo.com', 'Fullstack Developer', 'Exemplo.com'],
    ['Cientista de Dados (Python) na Acme', 'Cientista de Dados (Python)', 'Acme'],
  ])('separa a empresa em "%s"', (raw, title, company) => {
    expect(parseTitle(raw)).toMatchObject({ title, company });
  });

  it.each([
    '[Remoto] Full-stack Engineer React.js • Node.js (Exemplo)',
    '[Remoto] Back-end Engineer .Net (USD)',
    '[Remoto] Desenvolvedor IA - Programa AI Stack - Rio de Janeiro - RJ',
    '[Remoto] Desenvolvedor Front-end - Pleno',
    '[Remoto] Senior Full-stack Engineer - React.js, Nest.js, Kafka',
    '[Remoto] Desenvolvedor Backend - Java',
    '[Híbrido] Desenvolvedor Mobile - São Paulo',
    '[Remoto] Pessoa Desenvolvedora com foco no Back-end',
    'Desenvolvedor Front-End',
  ])('não inventa empresa em "%s"', (raw) => {
    const parsed = parseTitle(raw);

    expect(parsed.company).toBeNull();
    expect(parsed.title).toBe(raw.replace(/^\[[^\]]*\] /, ''));
  });

  it('guarda os marcadores iniciais como localização', () => {
    expect(parseTitle('[Híbrido / São Paulo][PJ] Dev na Acme')).toEqual({
      title: 'Dev',
      company: 'Acme',
      location: 'Híbrido / São Paulo / PJ',
    });
  });

  it('nunca devolve um título vazio', () => {
    expect(parseTitle('[Remoto]').title).toBe('[Remoto]');
  });
});
