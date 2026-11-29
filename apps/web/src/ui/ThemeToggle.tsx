import { Moon, Sun } from 'lucide-react';

import { useTheme } from '../lib/theme';
import { IconButton } from './IconButton';

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const Icon = theme === 'dark' ? Sun : Moon;

  return (
    <IconButton label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'} onClick={toggle}>
      <Icon className="size-4.5" aria-hidden />
    </IconButton>
  );
}
