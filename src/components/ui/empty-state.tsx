// Friendly placeholder for sections without data yet.
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

// Dashed placeholder for sections without data.
export function EmptyState({ title, children, className }: { title: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('border border-dashed border-edge-hi px-6 py-10 text-center', className)}>
      <p className="font-display text-lg font-semibold">{title}</p>
      {children && <div className="mt-2 text-mute">{children}</div>}
    </div>
  );
}

// Section title with an optional right-hand action.
export function SectionHeading({ title, children, id }: { title: string; children?: ReactNode; id?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <h2 id={id} className="text-2xl font-bold sm:text-3xl">
        {title}
      </h2>
      {children}
    </div>
  );
}
