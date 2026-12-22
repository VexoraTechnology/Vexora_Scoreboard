'use client';

// Entrance choreography: Reveal fades/slides a block in on scroll; Stagger/StaggerItem cascade children on load.
import * as m from 'motion/react-m';
import type { ReactNode } from 'react';

const EASE = [0.22, 0.8, 0.2, 1] as const;

export function Reveal({ children, delay = 0, y = 22, scale = false, className }: { children: ReactNode; delay?: number; y?: number; scale?: boolean; className?: string }) {
  return (
    <m.div className={className} initial={{ opacity: 0, y, scale: scale ? 0.96 : 1 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: true, margin: '0px 0px -8% 0px' }} transition={{ duration: 0.5, delay, ease: EASE }}>
      {children}
    </m.div>
  );
}

export function Stagger({ children, className, gap = 0.07, delay = 0 }: { children: ReactNode; className?: string; gap?: number; delay?: number }) {
  return (
    <m.div className={className} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: gap, delayChildren: delay } } }}>
      {children}
    </m.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <m.div className={className} variants={{ hidden: { opacity: 0, y: 24 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } }}>
      {children}
    </m.div>
  );
}
