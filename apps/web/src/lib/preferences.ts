/**
 * Preferências de quem usa este navegador. O armazenamento pode estar bloqueado
 * (janela anônima): a escolha só deixa de sobreviver ao recarregamento.
 */
export function readPreference(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Armazenamento bloqueado.
  }
}
