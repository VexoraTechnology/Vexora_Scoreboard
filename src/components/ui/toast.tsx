'use client';

// Lightweight toast notifications plus a helper that runs an async admin action, reporting failures consistently
// and sending the organiser back to the login page when the session has expired.
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import { ApiError, errorMessage } from '@/lib/client/api';
import { cn } from '@/lib/utils';

interface Toast {
  id: number;
  kind: 'success' | 'error';
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

// Context and live region for success and error notifications.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const push = useCallback((kind: Toast['kind'], message: string) => {
    const id = nextId.current++;
    setToasts((current) => [...current.slice(-3), { id, kind, message }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), kind === 'error' ? 7000 : 3500);
  }, []);

  const api = useMemo<ToastApi>(() => ({ success: (message) => push('success', message), error: (message) => push('error', message) }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-3 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:items-end">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex max-w-md items-start gap-3 border bg-panel-hi px-4 py-3 text-sm shadow-xl shadow-black/50',
              toast.kind === 'error' ? 'border-live/70' : 'border-cyan/50',
            )}
          >
            {toast.kind === 'error' ? (
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-live" />
            ) : (
              <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-cyan" />
            )}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// Access to the toast API; throws if used outside the provider.
export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}

// Runs `task`, shows `success` on completion and an error toast on failure; resolves to undefined when it failed.
export function useAction() {
  const toast = useToast();
  const router = useRouter();
  return useCallback(
    async <T,>(task: () => Promise<T>, success?: string): Promise<T | undefined> => {
      try {
        const result = await task();
        if (success) toast.success(success);
        return result;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          router.push('/admin/login');
          return undefined;
        }
        toast.error(errorMessage(error));
        return undefined;
      }
    },
    [toast, router],
  );
}
