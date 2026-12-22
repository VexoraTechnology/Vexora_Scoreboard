'use client';

// Accessible on/off toggle (role="switch") with a label and optional helper text.
import { useId } from 'react';
import { cn } from '@/lib/utils';

export function Switch({ checked, onChange, label, hint, className }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string; className?: string }) {
  const id = useId();
  return (
    <div className={cn('flex items-center justify-between gap-4', className)}>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-mute">{hint}</span>}
      </label>
      <button id={id} type="button" role="switch" aria-checked={checked} className="switch" onClick={() => onChange(!checked)}>
        <span />
      </button>
    </div>
  );
}
