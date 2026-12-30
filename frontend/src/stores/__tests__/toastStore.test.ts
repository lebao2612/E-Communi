import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { useToastStore, toast } from '../toastStore';

describe('toastStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useToastStore.setState({ toasts: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('adds and auto-removes toasts after duration', () => {
    toast.success('Đã lưu bài viết');
    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      message: 'Đã lưu bài viết',
      variant: 'success',
    });

    vi.advanceTimersByTime(3700);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it('caps visible toast stack to 4 items', () => {
    for (let i = 1; i <= 6; i += 1) {
      useToastStore.getState().addToast(`Toast ${i}`, 'info', 0);
    }

    const messages = useToastStore.getState().toasts.map((t) => t.message);
    expect(messages).toEqual(['Toast 3', 'Toast 4', 'Toast 5', 'Toast 6']);
  });

  it('removes a specific toast by id', () => {
    useToastStore.getState().addToast('Keep me', 'info', 0);
    useToastStore.getState().addToast('Remove me', 'error', 0);

    const target = useToastStore.getState().toasts[1];
    useToastStore.getState().removeToast(target.id);

    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(useToastStore.getState().toasts[0].message).toBe('Keep me');
  });
});
