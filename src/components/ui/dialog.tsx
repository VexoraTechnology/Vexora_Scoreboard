'use client';

// Accessible modal on the native <dialog> element (focus trap, Escape, inert background) with a scale-in/out animation.
import { X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Props { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; className?: string }

export function Dialog({ open, onClose, title, description, children, className }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) dialog.showModal();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={titleId} className="dialog" onClose={onClose} onClick={(event) => { if (event.target === ref.current) onClose(); }}>
      <AnimatePresence onExitComplete={() => ref.current?.close()}>
        {open && (
          <m.div key="panel" initial={{ opacity: 0, scale: 0.94, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 8 }} transition={{ duration: 0.2, ease: [0.22, 0.8, 0.2, 1] }}>
            <div className="hud hud-glow">
              <div className={cn('max-h-[92dvh] overflow-y-auto p-5 sm:p-7', className)}>
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <h2 id={titleId} className="text-3xl">{title}</h2>
                    {description && <p className="mt-2 text-mute">{description}</p>}
                  </div>
                  <button type="button" onClick={onClose} aria-label="Close dialog" className="btn btn-ghost btn-sm shrink-0">
                    <X aria-hidden="true" className="size-4" />
                  </button>
                </div>
                {children}
              </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </dialog>
  );
}

interface ConfirmProps { open: boolean; title: string; message: ReactNode; confirmLabel: string; danger?: boolean; pending?: boolean; onConfirm: () => void; onCancel: () => void }

// Standard confirmation step for risky actions.
export function ConfirmDialog({ open, title, message, confirmLabel, danger, pending, onConfirm, onCancel }: ConfirmProps) {
  return (
    <Dialog open={open} onClose={onCancel} title={title} className="sm:max-w-lg">
      <div className="space-y-6">
        <div className="text-mute">{message}</div>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
          <button type="button" className={cn('btn', danger ? 'btn-danger' : 'btn-primary')} disabled={pending} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </Dialog>
  );
}
