import type { ApiError as ApiErrorBody, AuthResponse, ErrorCode } from '@radar/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK',
    message: string,
    readonly details?: ApiErrorBody['details'],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  form?: FormData;
  query?: Record<string, string | number | boolean | undefined>;
}

const REFRESH_LOCK = 'radar-refresh';

/** Entre abas: duas renovações ao mesmo tempo derrubariam a sessão. */
function withCrossTabLock<T>(work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? locks.request(REFRESH_LOCK, work) : work();
}

/**
 * O access token fica só na memória; o refresh token, em um cookie que o JavaScript
 * não lê. Ao receber 401, o cliente renova a sessão uma vez e repete o pedido.
 */
export function createApiClient(baseUrl: string) {
  let accessToken: string | null = null;
  let refreshing: Promise<AuthResponse | null> | null = null;
  let onSessionExpired: (() => void) | undefined;

  async function send(path: string, options: RequestOptions, token: string | null) {
    // A base pode ser um endereço completo ou um caminho do próprio site ("/api").
    const url = new URL(`${baseUrl}${path}`, window.location.origin);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
    }
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';

    try {
      return await fetch(url, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.form ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
        credentials: 'include',
      });
    } catch {
      throw new ApiError(0, 'NETWORK', 'Não foi possível falar com o servidor');
    }
  }

  async function read<T>(response: Response): Promise<T> {
    const body = (await response.json().catch(() => null)) as unknown;
    if (response.ok) return body as T;

    const error = body as Partial<ApiErrorBody> | null;
    throw new ApiError(
      response.status,
      error?.code ?? 'INTERNAL_ERROR',
      error?.message ?? 'Algo deu errado',
      error?.details,
    );
  }

  /** Devolve nulo quando não há sessão válida. Falhas de rede são lançadas. */
  function refresh(): Promise<AuthResponse | null> {
    refreshing ??= withCrossTabLock(async () => {
      const response = await send('/auth/refresh', { method: 'POST', body: {} }, null);
      if (response.status === 401 || response.status === 403) {
        accessToken = null;
        return null;
      }
      const session = await read<AuthResponse>(response);
      accessToken = session.accessToken;
      return session;
    }).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  /** Envia com a sessão atual, renovando-a uma vez se tiver expirado. */
  async function authorized(path: string, options: RequestOptions): Promise<Response> {
    const used = accessToken;
    const response = await send(path, options, used);
    if (response.status !== 401 || !used) return response;

    // Outro pedido pode já ter renovado enquanto este esperava.
    const renewed = (accessToken !== null && accessToken !== used) || (await refresh());
    if (renewed) return send(path, options, accessToken);
    onSessionExpired?.();
    return response;
  }

  return {
    refresh,
    setAccessToken(token: string | null): void {
      accessToken = token;
    },
    onSessionExpired(listener: () => void): void {
      onSessionExpired = listener;
    },
    async request<T = void>(path: string, options: RequestOptions = {}): Promise<T> {
      return read<T>(await authorized(path, options));
    },
    /** Um arquivo protegido: um link comum não levaria o token. */
    async download(path: string): Promise<Blob> {
      const response = await authorized(path, {});
      return response.ok ? response.blob() : read<Blob>(response);
    },
  };
}

export const api = createApiClient(
  (import.meta.env.VITE_API_URL || 'http://localhost:3333').replace(/\/$/, ''),
);
