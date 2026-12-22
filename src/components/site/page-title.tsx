'use client';

// Page headline with a GSAP split-text entrance (React Bits SplitText). The plain text is in the server HTML, so it is readable
// before scripts run, by search engines and by screen readers; the animation itself skips under reduced motion.
import SplitText from '@/components/bits/SplitText';

export function PageTitle({ text, className }: { text: string; className?: string }) {
  return <SplitText text={text} tag="h1" splitType="words" delay={55} duration={0.7} ease="power3.out" from={{ opacity: 0, y: 28 }} to={{ opacity: 1, y: 0 }} threshold={0.1} textAlign="left" className={className} />;
}
