// Sticky glass header: logo, navigation and the primary call to action.
import Link from 'next/link';
import { Logo } from '@/components/site/logo';
import { NavLinks } from '@/components/site/nav-links';
import { registrationUrl } from '@/lib/registration';

export function SiteHeader() {
  const registration = registrationUrl();
  return (
    <header data-chrome className="sticky top-0 z-40 border-b border-white/10 bg-void/70 backdrop-blur-xl">
      <div className="relative mx-auto flex h-16 w-full max-w-[1760px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Link href="/" aria-label="Vexora Esport home" className="shrink-0"><Logo priority /></Link>
        <div className="flex items-center gap-3">
          <NavLinks />
          {registration && (
            <a href={registration} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm hidden md:inline-flex">
              Register
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          <Link href="/live" className="btn btn-primary btn-sm hidden sm:inline-flex">
            <span aria-hidden="true" className="size-2 rounded-full bg-white shadow-[0_0_8px_#fff]" />
            Watch live
          </Link>
        </div>
      </div>
      <div aria-hidden="true" className="h-px bg-gradient-to-r from-transparent via-cyan/70 to-transparent" />
    </header>
  );
}
