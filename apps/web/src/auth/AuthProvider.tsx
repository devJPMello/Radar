import type { AuthResponse } from '@radar/shared';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';

import { api } from '../lib/api/client';
import { authApi } from '../lib/api/endpoints';
import { AuthContext, type AuthState } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const signOut = useCallback(() => {
    api.setAccessToken(null);
    // Nenhum dado de uma conta fica visível para a próxima.
    queryClient.clear();
    setState({ status: 'anonymous' });
  }, [queryClient]);

  useEffect(() => {
    api.onSessionExpired(signOut);
    // Recupera a sessão do cookie, se houver.
    api
      .refresh()
      .then((session) =>
        setState(
          session ? { status: 'authenticated', user: session.user } : { status: 'anonymous' },
        ),
      )
      .catch(() => setState({ status: 'anonymous', connectionError: true }));
  }, [signOut]);

  const start = useCallback((session: AuthResponse, isNewAccount: boolean) => {
    api.setAccessToken(session.accessToken);
    setState({ status: 'authenticated', user: session.user, isNewAccount });
  }, []);

  const value = useMemo(
    () => ({
      state,
      login: async (input: Parameters<typeof authApi.login>[0]) =>
        start(await authApi.login(input), false),
      register: async (input: Parameters<typeof authApi.register>[0]) =>
        start(await authApi.register(input), true),
      logout: async () => {
        // Mesmo sem rede, a sessão local termina.
        await authApi.logout().catch(() => undefined);
        signOut();
      },
    }),
    [state, start, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
