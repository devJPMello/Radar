import { z } from 'zod';

/** `CHAVE=` no .env chega como string vazia; tratamos como ausente. */
const optionalString = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
);

const DEV_SECRET_MARKER = 'dev-only';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(3333),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    /** Prefixo das chaves das filas no Redis. */
    QUEUE_PREFIX: z.string().min(1).default('radar'),

    /** Origem do app web, usada em CORS e na proteção do cookie de refresh. */
    WEB_ORIGIN: z.url({ protocol: /^https?$/ }).default('http://localhost:5173'),

    JWT_ACCESS_SECRET: z.string().min(32),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    /** Use "none" apenas se web e API estiverem em sites diferentes (exige HTTPS). */
    COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).default('strict'),
    /** Tentativas por minuto e por IP nas rotas sensíveis. */
    AUTH_RATE_LIMIT: z.coerce.number().int().min(1).default(10),

    /**
     * Quantos proxies de confiança há na frente da API. O IP de quem pede vem do
     * `X-Forwarded-For`: com um número menor que o real, visitantes dividem o limite
     * de tentativas; com um maior, o cabeçalho pode ser forjado.
     */
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
    /** Prefixo (ex.: "/api") quando o navegador alcança a API por um proxy do app web. */
    API_PUBLIC_PATH: z
      .string()
      .regex(/^(\/[\w-]+)*$/, 'Use algo como "/api", sem barra no fim, ou deixe vazio')
      .default(''),

    /** Opcional. Aumenta o limite da API do GitHub de 60 para 5.000 requisições por hora. */
    GITHUB_TOKEN: optionalString,
    /** Desligue para a aplicação não coletar vagas nem varrer o pipeline sozinha. */
    INGESTION_SCHEDULE_ENABLED: z.stringbool().default(true),

    /** Outro arquivo de pesos do score. Padrão: apps/api/config/scoring.json. */
    SCORING_CONFIG_PATH: optionalString,

    AI_PROVIDER: z.enum(['none', 'openai', 'gemini']).default('none'),
    OPENAI_API_KEY: optionalString,
    GEMINI_API_KEY: optionalString,
    /** Substituem os modelos padrão do provedor. */
    AI_TEXT_MODEL: optionalString,
    AI_EMBEDDING_MODEL: optionalString,
    /** Soma de tokens de entrada e saída por dia (UTC). */
    AI_DAILY_TOKEN_LIMIT: z.coerce.number().int().min(0).default(200_000),
  })
  .superRefine((env, ctx) => {
    const requireKey = (key: 'OPENAI_API_KEY' | 'GEMINI_API_KEY') => {
      if (!env[key]) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `Obrigatória quando AI_PROVIDER=${env.AI_PROVIDER}`,
        });
      }
    };
    if (env.AI_PROVIDER === 'openai') requireKey('OPENAI_API_KEY');
    if (env.AI_PROVIDER === 'gemini') requireKey('GEMINI_API_KEY');

    if (env.NODE_ENV === 'production' && env.JWT_ACCESS_SECRET.includes(DEV_SECRET_MARKER)) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'O segredo de desenvolvimento não pode ser usado em produção',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Falha na inicialização se o ambiente estiver incompleto.
 * A mensagem cita apenas os nomes das variáveis, nunca os valores.
 */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (result.success) return result.data;

  const problems = result.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Variáveis de ambiente inválidas:\n${problems}`);
}
