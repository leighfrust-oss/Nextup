import { createStore } from './mini';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMsg {
  id: number;
  message: string;
  action?: ToastAction;
}

export const toasts = createStore<ToastMsg[]>([]);
let nextId = 1;

export function dismissToast(id: number) {
  toasts.set((list) => list.filter((t) => t.id !== id));
}

export function toast(message: string, action?: ToastAction) {
  const id = nextId++;
  toasts.set((list) => [...list.slice(-3), { id, message, action }]);
  window.setTimeout(() => dismissToast(id), action ? 7000 : 4000);
}
