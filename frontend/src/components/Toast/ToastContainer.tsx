import React from 'react';
import { useToastStore, ToastVariant } from '../../stores/toastStore';
import './ToastContainer.scss';

const VARIANT_ICONS: Record<ToastVariant, string> = {
    success: 'fa-solid fa-circle-check',
    error: 'fa-solid fa-circle-exclamation',
    warning: 'fa-solid fa-triangle-exclamation',
    info: 'fa-solid fa-circle-info',
};

const ToastContainer: React.FC = () => {
    const toasts = useToastStore((state) => state.toasts);
    const removeToast = useToastStore((state) => state.removeToast);

    if (toasts.length === 0) return null;

    return (
        <div className="toast-container" role="region" aria-live="polite" aria-label="Thông báo hệ thống">
            {toasts.map((item) => (
                <div key={item.id} className={`toast-item toast-${item.variant}`}>
                    <i className={VARIANT_ICONS[item.variant]}></i>
                    <span className="toast-message">{item.message}</span>
                    <button
                        type="button"
                        className="toast-close"
                        aria-label="Đóng thông báo"
                        onClick={() => removeToast(item.id)}
                    >
                        ×
                    </button>
                </div>
            ))}
        </div>
    );
};

export default ToastContainer;
