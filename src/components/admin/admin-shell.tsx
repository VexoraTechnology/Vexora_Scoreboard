'use client';

// Admin chrome: sidebar (top bar on phones) with navigation, the signed-in organiser, a link to the public site and logout.
import { Award, CalendarRange, Crosshair, ExternalLink, Handshake, Inbox, LayoutDashboard, LogOut, Swords, Trophy, Users } from 'lucide-react';
import * as m from 'motion/react-m';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Logo } from '@/components/site/logo';
import { ToastProvider } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { cn } from '@/lib/utils';

const ITEMS = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/admin/battle', label: 'Matches', icon: Crosshair, exact: false },
  { href: '/admin/matches', label: 'Head-to-head', icon: Swords, exact: false },
  { href: '/admin/tournaments', label: 'Tournaments', icon: Trophy, exact: false },
  { href: '/admin/mania', label: 'Monthly / Weekly Mania', icon: CalendarRange, exact: false },
  { href: '/admin/top-scores', label: 'Top Scores', icon: Award, exact: false },
  { href: '/admin/teams', label: 'Teams', icon: Users, exact: false },
  { href: '/admin/sponsors', label: 'Sponsors', icon: Handshake, exact: false },
  { href: '/admin/inbox', label: 'Inbox', icon: Inbox, exact: false },
] as const;

// Organiser chrome: navigation, signed-in user, logout, and the toast provider for every admin screen.
export function AdminShell({ userName, unread = 0, children }: { userName: string; unread?: number; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const logout = async (): Promise<void> => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/admin/login');
    router.refresh();
  };

  return (
    <ToastProvider>
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-cyan focus:px-4 focus:py-2 focus:font-semibold focus:text-void">
        Skip to content
      </a>
      <div className="flex-1 lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <aside aria-label="Organiser sidebar" className="border-b border-edge bg-panel/80 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between gap-3 px-4 py-3 lg:block lg:px-5 lg:py-6">
            <Link href="/admin" aria-label="Organiser dashboard">
              <Logo />
            </Link>
            <button type="button" onClick={() => void logout()} className="btn btn-ghost btn-sm lg:hidden">
              <LogOut aria-hidden="true" className="size-4" />
              Log out
            </button>
          </div>
          <nav aria-label="Organiser" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {ITEMS.map(({ href, label, icon: Icon, exact }) => {
              const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn('relative flex shrink-0 items-center gap-3 px-3 py-2.5 font-display text-lg font-bold uppercase tracking-wide transition-colors hover:bg-cyan/10', active ? 'text-cyan' : 'text-ice')}
                >
                  {active && <m.span layoutId="admin-nav-glow" className="absolute inset-0 border-l-2 border-cyan bg-gradient-to-r from-cyan/20 to-transparent shadow-[inset_12px_0_24px_-12px_rgba(34,230,255,0.6)]" />}
                  <Icon aria-hidden="true" className="relative size-5" />
                  <span className="relative">{label}</span>
                  {href === '/admin/inbox' && unread > 0 && <span className="relative ml-auto rounded-full bg-live px-2 text-sm text-white" aria-label={`${unread} unread`}>{unread}</span>}
                </Link>
              );
            })}
          </nav>
          <div className="hidden space-y-3 border-t border-edge p-5 lg:block">
            <p className="truncate text-sm text-mute">
              Signed in as <span className="font-semibold text-ice">{userName}</span>
            </p>
            <Link href="/" target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm w-full">
              <ExternalLink aria-hidden="true" className="size-4" />
              View public site
              <span className="sr-only"> (opens in a new tab)</span>
            </Link>
            <button type="button" onClick={() => void logout()} className="btn btn-ghost btn-sm w-full">
              <LogOut aria-hidden="true" className="size-4" />
              Log out
            </button>
          </div>
        </aside>
        <main id="admin-main" className="mx-auto w-full max-w-[1500px] min-w-0 px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </main>
      </div>
    </ToastProvider>
  );
}
