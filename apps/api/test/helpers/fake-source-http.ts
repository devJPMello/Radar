import type { SourceHttpClient } from '../../src/sources/source-http.client';

type Responder = (url: URL) => Response;

export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { 'content-type': 'application/json', ...init.headers },
  });
}

/** Substitui a rede: cada teste define o que cada endereço responde. */
export class FakeSourceHttp implements Pick<SourceHttpClient, 'get'> {
  readonly requests: URL[] = [];
  private routes: [string, Responder][] = [];

  /** O primeiro trecho registrado que estiver contido no endereço responde. */
  on(fragment: string, responder: Responder): void {
    this.routes = [[fragment, responder], ...this.routes.filter(([f]) => f !== fragment)];
  }

  get(url: string): Promise<Response> {
    const parsed = new URL(url);
    this.requests.push(parsed);
    const route = this.routes.find(([fragment]) => url.includes(fragment));
    return Promise.resolve(route ? route[1](parsed) : jsonResponse([], { status: 404 }));
  }

  reset(): void {
    this.requests.length = 0;
    this.routes = [];
  }
}
