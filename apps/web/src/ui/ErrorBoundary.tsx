import { Component, type ReactNode } from 'react';

import { Button } from './Button';

/** Uma tela que quebra não leva a navegação junto. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="space-y-3 rounded-2xl border border-line bg-surface p-8">
        <h1 className="text-lg font-semibold">Algo deu errado nesta tela</h1>
        <p className="text-sm text-muted">Recarregue a página para tentar de novo.</p>
        <Button onClick={() => window.location.reload()}>Recarregar</Button>
      </div>
    );
  }
}
