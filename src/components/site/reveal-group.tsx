'use client';

// Scroll reveal built on GSAP ScrollTrigger. Children marked data-reveal below the fold fade and rise into place in small staggered
// batches. Anything already on screen is left alone (no flash on load), and nothing animates when the visitor prefers reduced motion.
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useRef, type ElementType, type ReactNode } from 'react';

gsap.registerPlugin(useGSAP, ScrollTrigger);

export function RevealGroup({ children, className, as: Tag = 'div' }: { children: ReactNode; className?: string; as?: ElementType }) {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const below = gsap.utils.toArray<HTMLElement>('[data-reveal]', root.current).filter((item) => item.getBoundingClientRect().top > window.innerHeight);
        if (below.length === 0) return;
        gsap.set(below, { opacity: 0, y: 20 });
        ScrollTrigger.batch(below, { start: 'top 92%', once: true, onEnter: (batch) => { gsap.to(batch, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', stagger: 0.06, overwrite: true }); } });
      });
      return () => media.revert();
    },
    { scope: root },
  );
  return <Tag ref={root} className={className}>{children}</Tag>;
}
