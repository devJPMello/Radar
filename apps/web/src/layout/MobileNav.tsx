import { Menu } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import { IconButton } from '../ui/IconButton';
import { Logo } from '../ui/Logo';
import { Sidebar } from './Sidebar';

/** Gaveta modal: o próprio `<dialog>` prende o foco e fecha com Esc. */
function Drawer({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    // O teclado fecha com Esc (evento `close`); o clique no fundo é um atalho do mouse.
    <dialog
      ref={ref}
      aria-label="Menu"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-line bg-surface p-0 text-ink backdrop:bg-black/50"
    >
      <Sidebar onClose={onClose} />
    </dialog>
  );
}

/** Cabeçalho das telas estreitas, onde a barra lateral vira gaveta. */
export function MobileNav() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-surface/90 px-3 py-2 backdrop-blur">
      <IconButton label="Abrir menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <Menu className="size-5" aria-hidden />
      </IconButton>
      <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
        <Logo className="size-8" />
        Radar
      </Link>
      {open && <Drawer onClose={() => setOpen(false)} />}
    </header>
  );
}
