export interface SafeError {
  type: string;
  code?: string;
  stack?: string;
}

/**
 * Versão de um erro que pode ir para os logs.
 *
 * A mensagem é descartada de propósito: erros do Prisma, do `JSON.parse` e dos SDKs
 * de IA costumam repetir os dados de entrada, que aqui incluem currículos.
 * Ficam o tipo, o código e a pilha de chamadas, que não carregam dados.
 */
export function toSafeError(error: unknown): SafeError {
  if (!(error instanceof Error)) return { type: typeof error };

  const { code } = error as { code?: unknown };
  // Apenas linhas de frame: o cabeçalho da pilha repete a mensagem.
  const frames = error.stack?.split('\n').filter((line) => /^\s+at .+:\d+:\d+\)?$/.test(line));

  return {
    type: error.constructor.name,
    ...(typeof code === 'string' ? { code } : {}),
    ...(frames?.length ? { stack: frames.join('\n') } : {}),
  };
}
