import type { LoginInput, RegisterInput, User } from '@radar/shared';
import { createContext, useContext } from 'react';

export type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous'; connectionError?: boolean }
  /** `isNewAccount` leva quem acabou de se cadastrar ao onboarding. */
  | { status: 'authenticated'; user: User; isNewAccount?: boolean };

export interface AuthContextValue {
  state: AuthState;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth precisa de um AuthProvider');
  return value;
}
