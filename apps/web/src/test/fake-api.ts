import { vi } from 'vitest';

export interface FakeRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  authorization: string | null;
}

type Reply = Response | object | undefined;
type Handler = (request: FakeRequest) => Reply;
export type Routes = Record<string, Reply | Handler>;

export const reply = (status: number, body?: unknown): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

/**
 * Substitui o `fetch`. As rotas usam a forma "GET /feed"; rotas não declaradas
 * respondem 404, para um pedido inesperado aparecer no teste.
 */
export function fakeApi(routes: Routes) {
  const requests: FakeRequest[] = [];

  vi.stubGlobal(
    'fetch',
    vi.fn((input: URL, init: RequestInit = {}) => {
      const url = new URL(input);
      const headers = new Headers(init.headers);
      const request: FakeRequest = {
        method: init.method ?? 'GET',
        path: url.pathname,
        query: url.searchParams,
        body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : init.body,
        authorization: headers.get('Authorization'),
      };
      requests.push(request);

      const key = `${request.method} ${request.path}`;
      if (!(key in routes)) {
        return Promise.resolve(reply(404, { code: 'NOT_FOUND', message: `sem rota: ${key}` }));
      }
      const route = routes[key];
      // `object` também abrange funções, por isso a asserção.
      const result = typeof route === 'function' ? (route as Handler)(request) : route;
      if (result instanceof Response) return Promise.resolve(result.clone());
      return Promise.resolve(result === undefined ? reply(204) : reply(200, result));
    }),
  );

  return {
    requests,
    sent: (key: string) => requests.filter((r) => `${r.method} ${r.path}` === key),
  };
}
