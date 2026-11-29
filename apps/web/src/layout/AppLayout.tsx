import { Suspense, useState } from 'react';
import { Outlet, useLocation } from 'react-router';

import { readPreference, writePreference } from '../lib/preferences';
import { useHasSidebar } from '../lib/use-media-query';
import { cx } from '../ui/cx';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { Spinner } from '../ui/feedback';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

const COLLAPSED_KEY = 'radar:sidebar-collapsed';

/** Moldura das telas com sessão: barra lateral em telas largas, gaveta nas demais. */
export function AppLayout() {
  const hasSidebar = useHasSidebar();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => readPreference(COLLAPSED_KEY) === 'true');

  const toggleCollapse = () => {
    writePreference(COLLAPSED_KEY, String(!collapsed));
    setCollapsed(!collapsed);
  };

  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-card"
      >
        Pular para o conteúdo
      </a>
      {hasSidebar ? (
        <aside
          className={cx(
            'fixed inset-y-0 left-0 z-20 border-r border-line bg-surface transition-[width]',
            collapsed ? 'w-18' : 'w-64',
          )}
        >
          <Sidebar collapsed={collapsed} onToggleCollapse={toggleCollapse} />
        </aside>
      ) : (
        <MobileNav />
      )}
      <div
        className={cx(
          hasSidebar && 'transition-[padding]',
          hasSidebar && (collapsed ? 'pl-18' : 'pl-64'),
        )}
      >
        <main
          id="conteudo"
          tabIndex={-1}
          className="mx-auto max-w-[104rem] px-4 py-6 outline-none lg:px-8 lg:py-8"
        >
          {/* A chave por endereço tira o aviso de erro ao mudar de tela. */}
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<Spinner />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </>
  );
}
