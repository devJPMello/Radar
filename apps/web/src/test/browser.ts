/** O que o jsdom não implementa e a interface usa. */
type Viewport = 'desktop' | 'mobile';

let viewport: Viewport = 'desktop';

/** Largura simulada: decide entre a barra lateral e a gaveta. */
export function setViewport(next: Viewport): void {
  viewport = next;
}

export function installBrowserStubs(): void {
  window.matchMedia = (query: string) =>
    ({
      media: query,
      matches: query.includes('min-width') && viewport === 'desktop',
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;

  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
}
