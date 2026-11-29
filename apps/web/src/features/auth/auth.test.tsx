import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { reply } from '../../test/fake-api';
import { profile, session } from '../../test/fixtures';
import { renderApp } from '../../test/render';

const anonymous = reply(401, { code: 'INVALID_REFRESH_TOKEN', message: 'Sem sessão' });
const location = () => screen.getByTestId('location').textContent;

describe('autenticação', () => {
  it('leva quem não entrou ao login e volta ao destino depois', async () => {
    const { user, api } = renderApp('/perfil', {
      'POST /auth/refresh': anonymous,
      'POST /auth/login': session,
    });

    await user.type(await screen.findByLabelText('E-mail'), 'Alex@Example.com');
    await user.type(screen.getByLabelText('Senha'), 'senha-bem-grande');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    await screen.findByRole('heading', { name: 'Perfil' });
    expect(location()).toBe('/perfil');
    expect(api.sent('POST /auth/login')[0]?.body).toEqual({
      email: 'alex@example.com',
      password: 'senha-bem-grande',
    });
    expect(api.sent('GET /profile')[0]?.authorization).toBe('Bearer token-1');
  });

  it('mostra o erro do servidor', async () => {
    const { user } = renderApp('/entrar', {
      'POST /auth/refresh': anonymous,
      'POST /auth/login': reply(401, {
        code: 'INVALID_CREDENTIALS',
        message: 'E-mail ou senha incorretos',
      }),
    });

    await user.type(await screen.findByLabelText('E-mail'), 'alex@example.com');
    await user.type(screen.getByLabelText('Senha'), 'errada');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos');
  });

  it('valida o cadastro antes de enviar e leva ao onboarding', async () => {
    const { user, api } = renderApp('/cadastro', {
      'POST /auth/refresh': anonymous,
      'POST /auth/register': reply(201, session),
      'GET /profile': { ...profile, preferences: null },
      'GET /resumes/uploads': { items: [] },
      'GET /resumes/versions': { items: [] },
    });

    await user.type(await screen.findByLabelText('Nome'), 'Alex');
    await user.type(screen.getByLabelText('E-mail'), 'alex@example.com');
    await user.type(screen.getByLabelText('Senha'), 'curta');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(screen.getByLabelText('Senha')).toHaveAttribute('aria-invalid', 'true');
    expect(api.sent('POST /auth/register')).toHaveLength(0);

    await user.type(screen.getByLabelText('Senha'), '-agora-longa');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    await screen.findByRole('heading', { name: 'Vamos configurar seu radar' });
    expect(location()).toBe('/onboarding');
  });

  it('volta ao login quando sai', async () => {
    const { user } = renderApp('/', { 'POST /auth/logout': undefined });

    await user.click(await screen.findByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(location()).toBe('/entrar'));
  });
});
