import { create } from 'zustand';
import type { TransferTarget } from '../domain/engine';

export type ModalSpec =
  | { type: 'money'; mode: 'deposit' | 'withdraw'; accountId?: string }
  | { type: 'transfer'; fromId?: string; to?: TransferTarget; amount?: number }
  | { type: 'request' }
  | { type: 'details'; accountId?: string }
  | { type: 'tx'; id: string }
  | { type: 'notifications' };

export interface Toast {
  id: number;
  tone: 'success' | 'error' | 'info';
  title: string;
  body?: string;
}

interface UIState {
  modal: ModalSpec | null;
  open: (m: ModalSpec) => void;
  close: () => void;
  toasts: Toast[];
  toast: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
}

let toastId = 0;

export const useUI = create<UIState>((set, get) => ({
  modal: null,
  open: (modal) => set({ modal }),
  close: () => set({ modal: null }),
  toasts: [],
  toast: (t) => {
    const id = ++toastId;
    set({ toasts: [...get().toasts.slice(-2), { ...t, id }] });
    setTimeout(() => get().dismiss(id), t.tone === 'error' ? 5200 : 3600);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) }),
}));

export const toast = (t: Omit<Toast, 'id'>) => useUI.getState().toast(t);
