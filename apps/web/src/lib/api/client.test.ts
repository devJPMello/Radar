import { describe, expect, it, vi } from 'vitest';

import { fakeApi, reply } from '../../test/fake-api';
import { session } from '../../test/fixtures';
import { createApiClient } from './client';

const expired = reply(401, { code: 'UNAUTHORIZED', message: 'Expirou' });

/** Responde 401 para o token antigo e sucesso para o renovado. */
const protectedRoute = ({ authorization }: { authorization: string | null }) =>
  authorization === 'Bearer token-1' ? { ok: true } : expired;

function setup(refresh: Response | object = session) {
  const api = fakeApi({ 'POST /auth/refresh': refresh, 'GET /dados': protectedRoute });
  const client = createApiClient('http://api.test');
  const onExpired = vi.fn();
  client.onSessionExpired(onExpired);
  client.setAccessToken('token-velho');
  return { api, client, onExpired };
}

describe('cliente da API', () => {
  it('renova a sessão e repete o pedido', async () => {
    const { api, client } = setup();

    await expect(client.request('/dados')).resolves.toEqual({ ok: true });
    expect(api.sent('POST /auth/refresh')).toHaveLength(1);
    expect(api.sent('GET /dados').map((r) => r.authorization)).toEqual([
      'Bearer token-velho',
      'Bearer token-1',
    ]);
  });

  it('renova uma única vez para pedidos simultâneos', async () => {
    const { api, client } = setup();

    await Promise.all([client.request('/dados'), client.request('/dados')]);

    expect(api.sent('POST /auth/refresh')).toHaveLength(1);
  });

  it('avisa quando a sessão acabou de vez', async () => {
    const { client, onExpired } = setup(expired);

    await expect(client.request('/dados')).rejects.toMatchObject({ status: 401 });
    expect(onExpired).toHaveBeenCalled();
  });

  it('não encerra a sessão por falha do servidor ao renovar', async () => {
    const { client, onExpired } = setup(reply(503, { code: 'SERVICE_UNAVAILABLE' }));

    await expect(client.request('/dados')).rejects.toMatchObject({ status: 503 });
    expect(onExpired).not.toHaveBeenCalled();
  });

  it('entrega o código e os detalhes do erro', async () => {
    fakeApi({
      'GET /x': reply(400, {
        code: 'VALIDATION_FAILED',
        message: 'Dados inválidos',
        details: [{ path: 'email', message: 'ruim' }],
      }),
    });

    await expect(createApiClient('http://api.test').request('/x')).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
      message: 'Dados inválidos',
      details: [{ path: 'email', message: 'ruim' }],
    });
  });

  it('traduz falhas de rede', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    await expect(createApiClient('http://api.test').request('/x')).rejects.toMatchObject({
      code: 'NETWORK',
    });
  });

  it('aceita a API atrás de um caminho do próprio site', async () => {
    const fetch = vi.fn().mockResolvedValue(reply(200, {}));
    vi.stubGlobal('fetch', fetch);

    await createApiClient('/api').request('/feed', { query: { page: 2 } });

    expect(String(fetch.mock.calls[0]?.[0])).toBe(`${window.location.origin}/api/feed?page=2`);
  });

  it('omite parâmetros vazios', async () => {
    const api = fakeApi({ 'GET /feed': {} });

    await createApiClient('http://api.test').request('/feed', {
      query: { q: '', level: undefined, page: 2, recent: true },
    });

    expect(api.requests[0]?.query.toString()).toBe('page=2&recent=true');
  });
});
