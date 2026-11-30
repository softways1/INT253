import React from 'react';
import { useApp } from '../context/AppContext';

export function ToastStack() {
  const { toasts, removeToast } = useApp();

  return (
    <div id="toast-stack" className="toast-stack" aria-live="polite" aria-atomic="true">
      {toasts.map((t) => {
        const dotColor =
          t.type === 'error'
            ? '#EF4444'
            : t.type === 'warning'
            ? '#F59E0B'
            : t.type === 'success'
            ? '#10B981'
            : '#9F85F5';

        return (
          <div key={t.id} className="toast-item" role="status">
            <span
              style={{
                width: '9px',
                height: '9px',
                borderRadius: '9999px',
                background: dotColor,
                marginTop: '6px',
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, lineHeight: 1.45 }}>{t.message}</div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => removeToast(t.id)}
              style={{
                background: 'none',
                border: 'none',
                color: '#71717A',
                cursor: 'pointer',
                fontSize: '16px',
                lineHeight: 1,
                padding: '0 2px',
              }}
            >
              &times;
            </button>
          </div>
        );
      })}
    </div>
  );
}
