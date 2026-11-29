import { createContext, useContext } from 'react';

export interface Toast {
  message: string;
  action?: { label: string; run: () => void };
}

export const ToastContext = createContext<((toast: Toast) => void) | null>(null);

export function useToast(): (toast: Toast) => void {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast precisa de um ToastProvider');
  return show;
}
