'use client';

// Number that counts up from zero the first time it scrolls into view (instant with reduced motion).
import { animate, useInView } from 'motion/react';
import { useEffect, useRef } from 'react';

export function CountUp({ value, prefix = '', className }: { value: number; prefix?: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    const node = ref.current;
    if (!inView || !node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const format = (amount: number): string => `${prefix}${new Intl.NumberFormat('en-IN').format(amount)}`;
    const controls = animate(0, value, { duration: 1.4, ease: 'easeOut', onUpdate: (current) => (node.textContent = format(Math.round(current))) });
    return () => controls.stop();
  }, [inView, value, prefix]);
  return <span ref={ref} className={className}>{`${prefix}${new Intl.NumberFormat('en-IN').format(value)}`}</span>;
}
