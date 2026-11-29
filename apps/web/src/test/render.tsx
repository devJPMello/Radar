import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';

import { AppRoutes } from '../AppRoutes';
import { AuthProvider } from '../auth/AuthProvider';
import { createQueryClient } from '../lib/query';
import { ToastProvider } from '../ui/ToastProvider';
import { fakeApi, type Routes } from './fake-api';
import { feed, profile, session } from './fixtures';

function Location() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
}

/** A aplicação inteira em um endereço, com a API simulada e a sessão aberta. */
export function renderApp(path: string, routes: Routes = {}) {
  const api = fakeApi({
    'POST /auth/refresh': session,
    'GET /profile': profile,
    'GET /feed': feed([]),
    'GET /jobs/sources': [],
    ...routes,
  });
  const queryClient = createQueryClient();

  const view = render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[path]}>
            <AppRoutes />
            <Location />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );

  return { ...view, api, user: userEvent.setup() };
}
