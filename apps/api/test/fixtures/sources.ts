/** Respostas fictícias no formato das APIs do GitHub e da Remotive. */
export const JOB_BODY = `<!-- Preencha o template -->
## Descrição
Buscamos uma pessoa desenvolvedora para construir APIs em Node.js e TypeScript,
escrever testes automatizados, revisar código e acompanhar o produto em produção.

## Requisitos
- PostgreSQL, Git e Docker
- Boa comunicação com o time`;

// Instante fixo: duas chamadas devolvem a mesma publicação.
const NOW = Date.now();
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

export function githubIssue(overrides: Record<string, unknown> = {}) {
  const number = (overrides.number as number | undefined) ?? 1;
  return {
    number,
    title: '[Remoto] Desenvolvedor Back-end Júnior na Acme',
    body: JOB_BODY,
    html_url: `https://github.com/frontendbr/vagas/issues/${number}`,
    state: 'open',
    created_at: daysAgo(3),
    updated_at: daysAgo(2),
    labels: [{ name: 'Júnior' }, { name: 'CLT' }, { name: 'verificada' }],
    user: { login: 'quem-publicou' },
    ...overrides,
  };
}

export function remotiveJob(overrides: Record<string, unknown> = {}) {
  const id = (overrides.id as number | undefined) ?? 100;
  return {
    id,
    url: `https://remotive.com/remote-jobs/software-development/job-${id}`,
    title: 'Junior React Developer',
    company_name: 'Globex ',
    category: 'Software Development',
    tags: ['react'],
    job_type: 'full_time',
    publication_date: daysAgo(1).replace(/\.\d+Z$/, ''),
    candidate_required_location: 'Brazil',
    salary: '$40k - $50k',
    description: '<p>Build <strong>React</strong> interfaces with our team.</p>',
    ...overrides,
  };
}
