const TRACKING_PARAMS = /^(utm_\w+|fbclid|gclid|mc_cid|mc_eid|trk|refid)$/i;

/**
 * Forma única de um link, para reconhecer a mesma vaga colada de lugares diferentes:
 * sem âncora, sem rastreadores, com parâmetros ordenados e sem barra no final.
 */
export function canonicalizeUrl(value: string): string {
  const url = new URL(value);
  url.hash = '';
  url.username = '';
  url.password = '';
  for (const name of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.test(name)) url.searchParams.delete(name);
  }
  url.searchParams.sort();
  if (url.pathname !== '/') url.pathname = url.pathname.replace(/\/+$/, '');
  return url.toString();
}

/** Reconhece o link de uma issue, que pode ser lida pela API oficial. */
export function parseGithubIssueUrl(value: string): { repository: string; number: number } | null {
  const url = new URL(value);
  if (url.hostname !== 'github.com' && url.hostname !== 'www.github.com') return null;

  const match = url.pathname.match(/^\/([\w.-]+\/[\w.-]+)\/issues\/(\d+)\/?$/);
  return match ? { repository: match[1]!, number: Number(match[2]) } : null;
}
