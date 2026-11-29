import { hashPassword, verifyPassword } from './password';

describe('senha', () => {
  it('gera hash Argon2id e confere apenas a senha correta', async () => {
    const passwordHash = await hashPassword('senha-bem-grande');

    expect(passwordHash).toMatch(/^\$argon2id\$/);
    await expect(verifyPassword(passwordHash, 'senha-bem-grande')).resolves.toBe(true);
    await expect(verifyPassword(passwordHash, 'outra-senha')).resolves.toBe(false);
  });
});
