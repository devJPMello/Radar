/** Só endereços http(s) viram link: nada de `javascript:` digitado no campo de local. */
export function isHttpLink(value: string): boolean {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}
