import { create } from 'zustand';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
    id: string;
    message: string;
    variant: ToastVariant;
}

interface ToastState {
    toasts: ToastItem[];
    addToast: (message: string, variant?: ToastVariant, durationMs?: number) => void;
    removeToast: (id: string) => void;
}

const DEFAULT_DURATION_MS = 3600;

export const useToastStore = create<ToastState>((set) => ({
    toasts: [],

    addToast: (message, variant = 'info', durationMs = DEFAULT_DURATION_MS) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        set((state) => ({
            toasts: [...state.toasts.slice(-3), { id, message, variant }],
        }));

        if (durationMs > 0) {
            setTimeout(() => {
                set((state) => ({
                    toasts: state.toasts.filter((t) => t.id !== id),
                }));
            }, durationMs);
        }
    },

    removeToast: (id) =>
        set((state) => ({
            toasts: state.toasts.filter((t) => t.id !== id),
        })),
}));

export const toast = {
    success: (message: string) => useToastStore.getState().addToast(message, 'success'),
    error: (message: string) => useToastStore.getState().addToast(message, 'error', 4600),
    info: (message: string) => useToastStore.getState().addToast(message, 'info'),
    warning: (message: string) => useToastStore.getState().addToast(message, 'warning', 4200),
};
