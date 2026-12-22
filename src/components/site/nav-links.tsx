'use client';

// Primary navigation: sliding underline on desktop, a "Modes" hover menu, and an animated drawer on phones.
import { ChevronDown, Menu, X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { cn } from '@/lib/utils';

const LINKS = [{ href: '/live', label: 'Live' }, { href: '/tournaments', label: 'Tournaments' }, { href: '/schedule', label: 'Schedule' }, { href: '/standings', label: 'Standings' }, { href: '/mania', label: 'Mania' }, { href: '/top-scores', label: 'Top Scores' }, { href: '/rules', label: 'Rules' }, { href: '/about', label: 'About' }] as const;
const MODES = [{ href: '/modes/squad', label: 'Squad', note: '12 squads, 4 players each', color: 'bg-cyan' }, { href: '/modes/duo', label: 'Duo', note: '24 duos, 2 players each', color: 'bg-violet' }, { href: '/modes/solo', label: 'Solo', note: '50 players', color: 'bg-magenta' }] as const;
const active = (pathname: string, href: string): boolean => pathname === href || pathname.startsWith(`${href}/`);

function DesktopLink({ href, label, current }: { href: string; label: string; current: boolean }) {
  return (
    <Link href={href} aria-current={current ? 'page' : undefined} className={cn('relative px-3 py-2 font-display text-lg font-bold uppercase tracking-wide transition-colors hover:text-cyan', current ? 'text-cyan' : 'text-ice')}>
      {label}
      {current && <m.span layoutId="nav-underline" className="absolute inset-x-3 -bottom-0.5 h-0.5 bg-gradient-to-r from-cyan to-violet" />}
    </Link>
  );
}

export function NavLinks() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
        <DesktopLink href={LINKS[0].href} label={LINKS[0].label} current={active(pathname, LINKS[0].href)} />
        <div className="group relative">
          <button type="button" aria-haspopup="menu" className={cn('flex items-center gap-1 px-3 py-2 font-display text-lg font-bold uppercase tracking-wide transition-colors hover:text-cyan', pathname.startsWith('/modes') ? 'text-cyan' : 'text-ice')}>
            Modes <ChevronDown aria-hidden="true" className="size-4 transition-transform group-focus-within:rotate-180 group-hover:rotate-180" />
          </button>
          <div role="menu" className="invisible absolute left-0 top-full z-50 w-72 translate-y-2 pt-2 opacity-0 transition-all duration-200 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
            <div className="hud hud-glow">
              <div className="space-y-1 p-2">
                {MODES.map((mode) => (
                  <Link key={mode.href} role="menuitem" href={mode.href} className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-white/10">
                    <span aria-hidden="true" className={cn('h-8 w-1.5', mode.color)} />
                    <span><span className="block font-display text-xl font-bold uppercase leading-none">{mode.label}</span><span className="text-sm text-mute">{mode.note}</span></span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
        {LINKS.slice(1).map((link) => <DesktopLink key={link.href} href={link.href} label={link.label} current={active(pathname, link.href)} />)}
      </nav>
      <button type="button" className="btn btn-ghost btn-sm lg:hidden" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen((value) => !value)}>
        {open ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
      </button>
      <AnimatePresence>
        {open && (
          <m.nav id="mobile-nav" aria-label="Main" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.2 }} className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-edge bg-void/95 px-4 pb-4 backdrop-blur-xl lg:hidden">
            {[LINKS[0], ...MODES.map((mode) => ({ href: mode.href, label: `${mode.label} mode` })), ...LINKS.slice(1)].map((link, index) => (
              <m.div key={link.href} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.035 }}>
                <Link href={link.href} onClick={() => setOpen(false)} aria-current={active(pathname, link.href) ? 'page' : undefined} className={cn('block border-b border-edge py-3 font-display text-2xl font-bold uppercase transition-colors hover:text-cyan', active(pathname, link.href) ? 'text-cyan' : 'text-ice')}>{link.label}</Link>
              </m.div>
            ))}
          </m.nav>
        )}
      </AnimatePresence>
    </>
  );
}
