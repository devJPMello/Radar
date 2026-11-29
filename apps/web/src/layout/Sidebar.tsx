import { useQuery } from '@tanstack/react-query';
import { LogOut, PanelLeftClose, PanelLeftOpen, Plus, X } from 'lucide-react';
import { Link, NavLink } from 'react-router';

import { useAuth } from '../auth/auth-context';
import { entriesByDay, toDay } from '../features/agenda/calendar';
import { useAgenda } from '../features/agenda/useAgenda';
import { applicationsApi } from '../lib/api/endpoints';
import { queryKeys } from '../lib/query';
import { Avatar } from '../ui/Avatar';
import { buttonClass } from '../ui/button-class';
import { cx } from '../ui/cx';
import { IconButton } from '../ui/IconButton';
import { Logo } from '../ui/Logo';
import { ThemeToggle } from '../ui/ThemeToggle';
import { NAV_SECTIONS, type NavItem } from './navigation';

interface Props {
  /** Só os ícones; os nomes continuam disponíveis ao leitor de tela. */
  collapsed?: boolean;
  /** Na barra fixa: recolher e expandir. */
  onToggleCollapse?: () => void;
  /** Na gaveta do celular: fechar, inclusive ao escolher um destino. */
  onClose?: () => void;
}

interface Counter {
  count: number;
  /** O que o número significa, em texto. */
  text: string;
  tone: 'warning' | 'accent';
}

const COUNTER_TONES = {
  warning: 'bg-warning-soft text-warning',
  accent: 'bg-primary text-on-primary',
} as const;

const counter = (
  count: number,
  one: string,
  many: string,
  tone: Counter['tone'],
): Counter | undefined =>
  count ? { count, text: count === 1 ? `1 ${one}` : `${count} ${many}`, tone } : undefined;

/** O que pede atenção em qualquer tela: follow-ups atrasados e o que é de hoje. */
function useCounters(): Record<string, Counter | undefined> {
  const today = toDay(new Date());
  const board = useQuery({
    queryKey: queryKeys.applications,
    queryFn: applicationsApi.board,
    staleTime: 60_000,
  });
  const agenda = useAgenda(today, today);
  const cards = board.data?.items ?? [];
  const followUps = cards.filter((card) => card.followUp).length;
  const todays = entriesByDay(agenda.data?.items ?? [], cards).get(today)?.length ?? 0;

  return {
    '/candidaturas': counter(followUps, 'pede follow-up', 'pedem follow-up', 'warning'),
    '/agenda': counter(todays, 'compromisso hoje', 'compromissos hoje', 'accent'),
  };
}

function Item({
  item,
  collapsed,
  badge,
  onSelect,
}: {
  item: NavItem;
  collapsed: boolean;
  badge?: Counter;
  onSelect?: () => void;
}) {
  const { to, label, icon: Icon, end } = item;

  return (
    <li>
      <NavLink
        to={to}
        end={end}
        onClick={onSelect}
        title={collapsed ? label : undefined}
        className={cx(
          'relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium',
          'text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink',
          'aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold',
          'aria-[current=page]:text-primary-strong',
          collapsed && 'justify-center px-0',
        )}
      >
        <Icon className="size-4.5 shrink-0" aria-hidden />
        <span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span>
        {badge && (
          <span
            title={badge.text}
            className={cx(
              'rounded-full px-1.5 text-[11px] font-bold',
              COUNTER_TONES[badge.tone],
              collapsed ? 'absolute top-0 right-1' : 'ml-auto py-0.5',
            )}
          >
            <span aria-hidden>{badge.count}</span>
            <span className="sr-only">, {badge.text}</span>
          </span>
        )}
      </NavLink>
    </li>
  );
}

/** Navegação e conta. A mesma peça serve à barra fixa e à gaveta do celular. */
export function Sidebar({ collapsed = false, onToggleCollapse, onClose }: Props) {
  const { state, logout } = useAuth();
  const counters = useCounters();
  const user = state.status === 'authenticated' ? state.user : null;
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="flex h-full flex-col gap-4 p-3">
      <div className={cx('flex items-center gap-2', collapsed && 'flex-col')}>
        <Link to="/" onClick={onClose} className="flex min-w-0 items-center gap-2.5 px-1">
          <Logo />
          <span className={collapsed ? 'sr-only' : 'text-lg font-bold tracking-tight'}>Radar</span>
        </Link>
        <div className={cx(!collapsed && 'ml-auto')}>
          {onToggleCollapse && (
            <IconButton
              label={collapsed ? 'Expandir menu' : 'Recolher menu'}
              aria-expanded={!collapsed}
              onClick={onToggleCollapse}
            >
              <Toggle className="size-4.5" aria-hidden />
            </IconButton>
          )}
          {onClose && (
            <IconButton label="Fechar menu" onClick={onClose}>
              <X className="size-4.5" aria-hidden />
            </IconButton>
          )}
        </div>
      </div>

      <Link
        to="/vagas/nova"
        onClick={onClose}
        title={collapsed ? 'Adicionar vaga' : undefined}
        className={cx(buttonClass(), collapsed && 'px-0')}
      >
        <Plus className="size-4.5" aria-hidden />
        <span className={cx(collapsed && 'sr-only')}>Adicionar vaga</span>
      </Link>

      <nav aria-label="Principal" className="min-h-0 flex-1 space-y-4 overflow-y-auto">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title}>
            <p
              className={cx(
                'px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase',
                collapsed && 'sr-only',
              )}
            >
              {section.title}
            </p>
            <ul className="space-y-1">
              {section.items.map((item) => (
                <Item
                  key={item.to}
                  item={item}
                  collapsed={collapsed}
                  badge={counters[item.to]}
                  onSelect={onClose}
                />
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div
        className={cx('flex items-center gap-1 border-t border-line pt-3', collapsed && 'flex-col')}
      >
        {user && (
          <Link
            to="/perfil"
            onClick={onClose}
            title={`${user.name} (${user.email})`}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 hover:bg-surface-muted"
          >
            <Avatar name={user.name} />
            <span className={collapsed ? 'sr-only' : 'min-w-0'}>
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block truncate text-xs text-muted">{user.email}</span>
            </span>
          </Link>
        )}
        <ThemeToggle />
        <IconButton label="Sair" onClick={() => void logout()}>
          <LogOut className="size-4.5" aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}
