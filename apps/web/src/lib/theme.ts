import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { readPreference, writePreference } from './preferences';
import { matches, subscribeToQuery } from './use-media-query';

/** A mesma chave é lida pelo script de `index.html`, antes da primeira pintura. */
export const THEME_KEY = 'radar:theme';
const SYSTEM_DARK = '(prefers-color-scheme: dark)';

export type Theme = 'light' | 'dark';

const listeners = new Set<() => void>();
const current = (): Theme =>
  document.documentElement.classList.contains('dark') ? 'dark' : 'light';

function apply(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => void listeners.delete(notify);
}

/** O tema escolhido; sem escolha, o do sistema, acompanhando suas mudanças. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, current);

  useEffect(() => {
    const follow = () => {
      const stored = readPreference(THEME_KEY);
      const system = matches(SYSTEM_DARK) ? 'dark' : 'light';
      apply(stored === 'light' || stored === 'dark' ? stored : system);
    };
    follow();
    return subscribeToQuery(SYSTEM_DARK, follow);
  }, []);

  const toggle = useCallback(() => {
    const next = current() === 'dark' ? 'light' : 'dark';
    writePreference(THEME_KEY, next);
    apply(next);
  }, []);

  return { theme, toggle };
}
