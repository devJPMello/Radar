import {
  BarChart3,
  Briefcase,
  CalendarDays,
  type LucideIcon,
  Radar,
  SquareKanban,
  UserRound,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Marcado só no endereço exato. */
  end?: boolean;
}

export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Descobrir',
    items: [
      { to: '/', label: 'Feed', icon: Radar, end: true },
      { to: '/vagas', label: 'Todas as vagas', icon: Briefcase },
    ],
  },
  {
    title: 'Acompanhar',
    items: [
      { to: '/candidaturas', label: 'Candidaturas', icon: SquareKanban },
      { to: '/agenda', label: 'Agenda', icon: CalendarDays },
      { to: '/painel', label: 'Painel', icon: BarChart3 },
    ],
  },
  {
    title: 'Você',
    items: [{ to: '/perfil', label: 'Perfil e currículo', icon: UserRound }],
  },
];
