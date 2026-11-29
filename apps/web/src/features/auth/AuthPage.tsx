import { loginSchema, registerSchema } from '@radar/shared';
import { useMutation } from '@tanstack/react-query';
import { ShieldCheck, SquareKanban, Target } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';

import { useAuth } from '../../auth/auth-context';
import { Button } from '../../ui/Button';
import { Card, ErrorNotice } from '../../ui/feedback';
import { Field } from '../../ui/Field';
import { Logo } from '../../ui/Logo';
import { ThemeToggle } from '../../ui/ThemeToggle';

const HIGHLIGHTS = [
  {
    icon: Target,
    title: 'Compatibilidade explicada',
    text: 'Cada vaga ganha uma nota, com o que você tem e o que falta.',
  },
  {
    icon: ShieldCheck,
    title: 'Currículo ajustado sem inventar nada',
    text: 'A IA reescreve o que já é seu, e você decide cada mudança.',
  },
  {
    icon: SquareKanban,
    title: 'Candidaturas em um quadro',
    text: 'Etapas, anotações e o currículo enviado para cada empresa.',
  },
];

// Conta criada pelo seed, com credenciais públicas.
const DEMO = { email: 'demo@radar.local', password: 'radar-demo-2026' };

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { state, login, register } = useAuth();
  const isRegister = mode === 'register';
  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = useMutation({
    mutationFn: async (input: typeof values) => {
      if (isRegister) await register(registerSchema.parse(input));
      else await login(loginSchema.parse(input));
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const result = (isRegister ? registerSchema : loginSchema).safeParse(values);
    if (!result.success) {
      setErrors(
        Object.fromEntries(
          result.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      return;
    }
    setErrors({});
    submit.mutate(values);
  };

  const field = (name: keyof typeof values) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
  });

  return (
    <div className="grid grid-cols-1 min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Apresentação do produto, só onde sobra espaço. */}
      <aside className="hidden flex-col justify-between bg-linear-to-br from-indigo-700 via-indigo-600 to-violet-700 p-12 text-white lg:flex">
        <p className="flex items-center gap-3 text-xl font-bold">
          <Logo className="size-10 rounded-xl ring-1 ring-white/30" />
          Radar
        </p>
        <div className="max-w-md space-y-8">
          <p className="text-4xl leading-tight font-bold tracking-tight">
            Menos vagas para ler. Mais vagas que fazem sentido.
          </p>
          <ul className="space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-indigo-100">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-indigo-100">Vagas de tecnologia, do anúncio à proposta.</p>
      </aside>

      <main className="relative flex flex-col justify-center px-4 py-10">
        <div className="absolute top-3 right-3">
          <ThemeToggle />
        </div>
        <div className="mx-auto w-full max-w-sm">
          <div className="flex flex-col items-center gap-2 text-center">
            <Logo className="size-12 lg:hidden" />
            <h1 className="text-3xl font-bold">Radar</h1>
            <p className="mb-6 text-sm text-muted">
              Vagas de tecnologia filtradas pelo que importa para você.
            </p>
          </div>

          <Card>
            <h2 className="mb-4 text-lg font-semibold">{isRegister ? 'Criar conta' : 'Entrar'}</h2>
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {isRegister && <Field label="Nome" autoComplete="name" {...field('name')} />}
              <Field label="E-mail" type="email" autoComplete="email" {...field('email')} />
              <Field
                label="Senha"
                type="password"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                hint={isRegister ? 'Pelo menos 10 caracteres' : undefined}
                {...field('password')}
              />
              {submit.isError && <ErrorNotice error={submit.error} />}
              {state.status === 'anonymous' && state.connectionError && (
                <ErrorNotice error={new Error('Não foi possível falar com o servidor')} />
              )}
              <Button type="submit" className="w-full" disabled={submit.isPending}>
                {isRegister ? 'Criar conta' : 'Entrar'}
              </Button>
              {!isRegister && import.meta.env.VITE_DEMO_LOGIN === 'true' && (
                <Button
                  variant="secondary"
                  className="w-full"
                  disabled={submit.isPending}
                  onClick={() => submit.mutate({ name: '', ...DEMO })}
                >
                  Explorar com a conta de demonstração
                </Button>
              )}
            </form>
          </Card>

          <p className="mt-4 text-center text-sm text-muted">
            {isRegister ? 'Já tem conta? ' : 'Ainda não tem conta? '}
            <Link
              to={isRegister ? '/entrar' : '/cadastro'}
              className="font-medium text-primary hover:underline"
            >
              {isRegister ? 'Entrar' : 'Criar conta'}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
