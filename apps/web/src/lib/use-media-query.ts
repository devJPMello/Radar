import { useCallback, useSyncExternalStore } from 'react';

const supported = () => typeof window.matchMedia === 'function';

export const matches = (query: string): boolean => supported() && window.matchMedia(query).matches;

export function subscribeToQuery(query: string, notify: () => void): () => void {
  if (!supported()) return () => {};
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

/** Se a janela atende à consulta CSS, acompanhando mudanças de tamanho. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((notify: () => void) => subscribeToQuery(query, notify), [query]);
  return useSyncExternalStore(subscribe, () => matches(query));
}

/**
 * Se há espaço para a barra lateral fixa (o `lg` do Tailwind). Escolher em código,
 * e não só em CSS, deixa um único menu na página.
 */
export const useHasSidebar = () => useMediaQuery('(min-width: 64rem)');
