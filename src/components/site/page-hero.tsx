// Consistent hero banner for content pages: animated light beams behind a bold title.
import type { ReactNode } from 'react';
import { Stagger, StaggerItem } from '@/components/motion/reveal';

export function PageHero({ title, subtitle, children, mode }: { title: string; subtitle?: string; children?: ReactNode; mode?: string }) {
  return (
    <section data-mode={mode} className="relative isolate -mx-4 -mt-8 mb-12 overflow-hidden px-4 py-16 sm:-mx-6 sm:px-6 sm:py-24 lg:-mx-10 lg:px-10">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <div className="absolute left-[10%] top-[-30%] h-[160%] w-[40%] origin-top animate-beam bg-[conic-gradient(from_180deg_at_50%_0%,transparent_42%,color-mix(in_srgb,var(--mode)_45%,transparent)_50%,transparent_58%)] blur-md" />
        <div className="absolute right-[8%] top-[-30%] h-[160%] w-[40%] origin-top animate-beam bg-[conic-gradient(from_180deg_at_50%_0%,transparent_42%,rgb(139_92_255/0.4)_50%,transparent_58%)] blur-md [animation-direction:alternate-reverse] [animation-duration:11s]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_55%,var(--color-void))]" />
      </div>
      <Stagger className="mx-auto max-w-[1760px] space-y-5">
        <StaggerItem><h1 className="text-balance text-6xl sm:text-8xl"><span className="grad-text">{title}</span></h1></StaggerItem>
        {subtitle && <StaggerItem><p className="max-w-2xl text-xl text-mute sm:text-2xl">{subtitle}</p></StaggerItem>}
        {children && <StaggerItem>{children}</StaggerItem>}
      </Stagger>
    </section>
  );
}
