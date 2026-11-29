import type { ConfigService } from '@nestjs/config';

import { FakeSourceHttp, jsonResponse } from '../../test/helpers/fake-source-http';
import { githubIssue, remotiveJob } from '../../test/fixtures/sources';
import type { Env } from '../config/env';
import { GithubAdapter } from './github/github.adapter';
import { GithubClient, nextPageUrl, rateLimitReset } from './github/github.client';
import { RemotiveAdapter } from './remotive/remotive.adapter';
import { normalizedJobSchema } from './source-adapter';

const now = new Date();
const config = { repository: 'frontendbr/vagas' };
const NEXT = '<https://api.github.com/repositories/1/issues?page=2>; rel="next"';

function setup(token?: string) {
  const http = new FakeSourceHttp();
  const client = new GithubClient(http, { get: () => token } as unknown as ConfigService<
    Env,
    true
  >);
  return {
    http,
    github: new GithubAdapter(client),
    remotive: new RemotiveAdapter(http),
  };
}

describe('GithubAdapter', () => {
  it('busca só as abertas na primeira coleta e todas depois', async () => {
    const { http, github } = setup();
    http.on('/issues', () => jsonResponse([githubIssue()]));

    const first = await github.collect({ config, cursor: null, now });
    await github.collect({ config, cursor: first.cursor, now });

    const [initial, incremental] = http.requests.map((url) => url.searchParams);
    expect(initial?.get('state')).toBe('open');
    expect(initial?.get('direction')).toBe('asc');
    expect(incremental?.get('state')).toBe('all');
    expect(incremental?.get('since')).toBe((first.cursor as { updatedSince: string }).updatedSince);
  });

  it('ignora pull requests, avisos e itens fora do formato', async () => {
    const { http, github } = setup();
    http.on('/issues', () =>
      jsonResponse([
        githubIssue({ number: 1 }),
        githubIssue({ number: 2, pull_request: {} }),
        githubIssue({ number: 3, labels: [{ name: '⚠️ Avisos' }] }),
        { number: 'x' },
      ]),
    );

    const result = await github.collect({ config, cursor: null, now });

    expect(result.postings.map((posting) => posting.externalId)).toEqual(['1']);
    expect(result.invalid).toBe(1);
  });

  it('não guarda quem publicou a vaga', async () => {
    const { http, github } = setup();
    http.on('/issues', () => jsonResponse([githubIssue()]));

    const { postings } = await github.collect({ config, cursor: null, now });

    expect(JSON.stringify(postings)).not.toContain('quem-publicou');
  });

  it('não cria vagas fechadas nem antigas que só receberam comentários', async () => {
    const { http, github } = setup();
    http.on('/issues', () =>
      jsonResponse([
        githubIssue({ number: 1, state: 'closed' }),
        githubIssue({ number: 2, created_at: '2020-01-01T00:00:00Z' }),
        githubIssue({ number: 3 }),
      ]),
    );

    const { postings } = await github.collect({ config, cursor: null, now });

    expect(postings.map((posting) => posting.creatable)).toEqual([false, false, true]);
  });

  it('segue a paginação e respeita o limite de páginas', async () => {
    const { http, github } = setup();
    http.on('/issues', () => jsonResponse([githubIssue()], { headers: { link: NEXT } }));
    http.on('page=2', () =>
      jsonResponse([githubIssue({ number: 2 })], { headers: { link: NEXT } }),
    );

    await github.collect({ config: { ...config, maxPages: 3 }, cursor: null, now });

    expect(http.requests).toHaveLength(3);
  });

  it('para antes de esgotar a cota', async () => {
    const { http, github } = setup();
    http.on('/issues', () =>
      jsonResponse([githubIssue()], { headers: { link: NEXT, 'x-ratelimit-remaining': '5' } }),
    );

    await github.collect({ config, cursor: null, now });

    expect(http.requests).toHaveLength(1);
  });

  it('aproveita as páginas já lidas quando o limite estoura no meio', async () => {
    const { http, github } = setup();
    http.on('/issues', () => jsonResponse([githubIssue()], { headers: { link: NEXT } }));
    http.on('page=2', () => jsonResponse({}, { status: 429 }));

    await expect(github.collect({ config, cursor: null, now })).resolves.toMatchObject({
      postings: [{ externalId: '1' }],
    });
  });

  it.each([
    [403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '2000000000' }, 'RATE_LIMITED'],
    [403, {}, 'SOURCE_UNAVAILABLE'],
    [404, {}, 'SOURCE_NOT_FOUND'],
    [502, {}, 'SOURCE_UNAVAILABLE'],
  ])('trata a resposta %i', async (status, headers, code) => {
    const { http, github } = setup();
    http.on('/issues', () => jsonResponse({}, { status, headers }));

    await expect(github.collect({ config, cursor: null, now })).rejects.toMatchObject({ code });
  });

  it('normaliza para o formato único', async () => {
    const { http, github } = setup();
    http.on('/issues', () => jsonResponse([githubIssue()]));
    const { postings } = await github.collect({ config, cursor: null, now });

    const job = normalizedJobSchema.parse(github.normalize(postings[0]!.payload));

    expect(job).toMatchObject({
      title: 'Desenvolvedor Back-end Júnior',
      company: 'Acme',
      location: 'Remoto',
      tags: ['Júnior', 'CLT'],
    });
    expect(job.description).not.toContain('<!--');
  });
});

describe('limites do GitHub', () => {
  const response = (status: number, headers: Record<string, string> = {}) =>
    new Response(null, { status, headers });

  it('prioriza retry-after', () => {
    const reset = rateLimitReset(response(403, { 'retry-after': '30' }), 1_000);
    expect(reset?.getTime()).toBe(31_000);
  });

  it('espera até a renovação da cota', () => {
    const headers = { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '500' };
    expect(rateLimitReset(response(403, headers))?.getTime()).toBe(500_000);
  });

  it('só segue páginas da própria API, que recebem o token', () => {
    expect(nextPageUrl('<https://evil.example/?page=2>; rel="next"')).toBeNull();
    expect(nextPageUrl(NEXT)).toContain('page=2');
  });
});

describe('RemotiveAdapter', () => {
  const body = {
    jobs: [
      remotiveJob(),
      remotiveJob({ id: 101, category: 'Sales' }),
      remotiveJob({ id: 102, publication_date: 'ontem' }),
    ],
  };

  it('faz uma única consulta e fica só com as áreas de tecnologia', async () => {
    const { http, remotive } = setup();
    http.on('remotive.com', () => jsonResponse(body));

    const result = await remotive.collect({ config: {}, cursor: null, now });

    expect(http.requests).toHaveLength(1);
    expect(result.postings.map((posting) => posting.externalId)).toEqual(['100']);
    expect(result.invalid).toBe(1);
  });

  it('normaliza HTML, data sem fuso e salário', async () => {
    const { http, remotive } = setup();
    http.on('remotive.com', () =>
      jsonResponse({ jobs: [remotiveJob({ publication_date: '2026-11-20T10:00:00' })] }),
    );
    const { postings } = await remotive.collect({ config: {}, cursor: null, now });

    expect(normalizedJobSchema.parse(remotive.normalize(postings[0]!.payload))).toMatchObject({
      company: 'Globex',
      description: 'Build **React** interfaces with our team.',
      location: 'Brazil',
      tags: ['react', 'full_time', 'Salário: $40k - $50k'],
      publishedAt: '2026-11-20T10:00:00.000Z',
    });
  });

  it('respeita o pedido de espera', async () => {
    const { http, remotive } = setup();
    http.on('remotive.com', () => jsonResponse({}, { status: 429 }));

    await expect(remotive.collect({ config: {}, cursor: null, now })).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
  });
});
