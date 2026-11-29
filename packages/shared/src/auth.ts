import { z } from 'zod';

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email('E-mail inválido'));

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome').max(100),
  email: emailSchema,
  password: z.string().min(10, 'Use pelo menos 10 caracteres').max(128),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Clientes web usam o cookie; clientes nativos enviam o token no corpo. */
export const refreshSchema = z.object({
  refreshToken: z.string().min(1).max(200).optional(),
});
export type RefreshInput = z.infer<typeof refreshSchema>;

export const userSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: z.enum(['USER', 'ADMIN']),
});
export type User = z.infer<typeof userSchema>;

export const authResponseSchema = z.object({
  accessToken: z.string(),
  /** Validade do access token, em segundos. */
  expiresIn: z.number().int(),
  user: userSchema,
  /** Presente apenas para clientes que pediram o token no corpo. */
  refreshToken: z.string().optional(),
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

/** Cabeçalho com o qual um cliente nativo pede o refresh token no corpo. */
export const TOKEN_TRANSPORT_HEADER = 'x-token-transport';
