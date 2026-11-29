import '@testing-library/jest-dom/vitest';

import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

import { api } from '../lib/api/client';
import { installBrowserStubs, setViewport } from './browser';

installBrowserStubs();

// A primeira tela carregada sob demanda importa bibliotecas pesadas (gráficos).
configure({ asyncUtilTimeout: 5_000 });

afterEach(() => {
  cleanup();
  api.setAccessToken(null);
  vi.unstubAllGlobals();
  setViewport('desktop');
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
});
