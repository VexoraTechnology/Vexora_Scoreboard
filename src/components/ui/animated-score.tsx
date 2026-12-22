'use client';

// Score number that rolls like a flip counter and flashes a glow when it changes (rises roll up, drops roll down).
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useState } from 'react';
import { cn } from '@/lib/utils';

export function AnimatedScore({ value, label, className }: { value: number; label: string; className?: string }) {
  const [previous, setPrevious] = useState(value);
  const [direction, setDirection] = useState<1 | -1>(1);
  if (value !== previous) {
    setPrevious(value);
    setDirection(value > previous ? 1 : -1);
  }
  return (
    <span className={cn('score-num relative inline-flex min-w-[1ch] justify-center overflow-hidden text-center', className)}>
      <span className="sr-only">{`${label} ${value}`}</span>
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span key={value} aria-hidden="true" className="inline-block" initial={{ y: `${direction * -70}%`, opacity: 0 }} animate={{ y: '0%', opacity: 1, filter: ['drop-shadow(0 0 22px rgba(34,230,255,0.95))', 'drop-shadow(0 0 0 rgba(34,230,255,0))'] }} exit={{ y: `${direction * 70}%`, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 30, filter: { duration: 0.9 } }}>
          {value}
        </m.span>
      </AnimatePresence>
    </span>
  );
}
