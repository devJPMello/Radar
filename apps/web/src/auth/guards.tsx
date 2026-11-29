import { Navigate, Outlet, useLocation } from 'react-router';

import { Spinner } from '../ui/feedback';
import { useAuth } from './auth-context';

/** Páginas que exigem sessão. */
export function RequireAuth() {
  const { state } = useAuth();
  const location = useLocation();

  if (state.status === 'loading') return <Spinner />;
  if (state.status === 'anonymous') {
    return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

/** Login e cadastro: quem já entrou segue em frente. */
export function PublicOnly() {
  const { state } = useAuth();
  const location = useLocation();

  if (state.status === 'loading') return <Spinner />;
  if (state.status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={state.isNewAccount ? '/onboarding' : (from ?? '/')} replace />;
  }
  return <Outlet />;
}
