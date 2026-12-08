import React, {
  createContext,
  useCallback,
  useContext,
  useState,
  ReactNode,
} from 'react';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ToastContextType {
  showToast: (message: string, variant?: ToastVariant) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info') => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, message, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const handleConfirmChoice = (accepted: boolean) => {
    if (confirmState) {
      confirmState.resolve(accepted);
      setConfirmState(null);
    }
  };

  const getToastStyle = (variant: ToastVariant) => {
    switch (variant) {
      case 'success':
        return 'bg-soft-sage/95 dark:bg-[#0D2A24]/95 border-mint-emerald text-on-soft-sage dark:text-luminous-mint';
      case 'error':
        return 'bg-soft-coral/95 dark:bg-[#2F1417]/95 border-on-soft-coral/50 text-on-soft-coral dark:text-soft-coral';
      case 'warning':
        return 'bg-warm-sand/95 dark:bg-[#2D220D]/95 border-[#F59E0B]/60 text-on-warm-sand dark:text-warm-gold';
      default:
        return 'bg-light-surface-container/95 dark:bg-dark-surface-container/95 border-light-outline text-light-on-surface dark:text-dark-on-surface';
    }
  };

  return (
    <ToastContext.Provider value={{ showToast, confirm }}>
      {children}

      {/* Floating Toast Stack */}
      <div
        aria-live="polite"
        className="fixed top-5 right-5 z-[11000] flex flex-col gap-2 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-xl backdrop-blur-md flex items-start justify-between gap-2 text-sm font-body ${getToastStyle(
              t.variant
            )}`}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((item) => item.id !== t.id))
              }
              aria-label="Dismiss notification"
              className="font-bold leading-none px-1 opacity-75 hover:opacity-100"
            >
              &times;
            </button>
          </div>
        ))}
      </div>

      {/* Confirmation Dialog Modal */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="geotrust-confirm-title"
          className="fixed inset-0 z-[11050] flex items-center justify-center p-4 bg-forest-slate/70 backdrop-blur-sm"
          onClick={() => handleConfirmChoice(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="geotrust-confirm-title"
              className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
            >
              {confirmState.options.title}
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              {confirmState.options.message}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline dark:border-dark-outline">
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                className="px-4 py-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-mint-emerald"
              >
                {confirmState.options.cancelLabel || 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmChoice(true)}
                className={`px-5 py-2 rounded-full font-label text-xs font-semibold shadow-sm hover:opacity-95 ${
                  confirmState.options.danger
                    ? 'bg-[#EF4444] text-white'
                    : 'bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald'
                }`}
              >
                {confirmState.options.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
};
