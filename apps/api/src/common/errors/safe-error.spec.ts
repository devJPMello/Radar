import { toSafeError } from './safe-error';

describe('toSafeError', () => {
  it('nunca inclui a mensagem, mesmo com várias linhas', () => {
    const error = new SyntaxError('Unexpected token\n    at "Maria da Silva, CPF 000"');
    const safe = toSafeError(error);

    expect(safe.type).toBe('SyntaxError');
    expect(JSON.stringify(safe)).not.toContain('Maria da Silva');
    expect(safe.stack).toContain('safe-error.spec');
  });

  it('preserva o código do erro', () => {
    const error = Object.assign(new Error('dados sensíveis'), { code: 'P2002' });
    expect(toSafeError(error)).toMatchObject({ type: 'Error', code: 'P2002' });
  });

  it('não serializa valores que não são erros', () => {
    expect(toSafeError('conteúdo do currículo')).toEqual({ type: 'string' });
  });
});
