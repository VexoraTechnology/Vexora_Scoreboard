// Layout of every public page: skip link, header, pull-to-refresh, content and footer (on Rules and About only).
import type { ReactNode } from 'react';
import { FooterSlot } from '@/components/site/footer-slot';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { PullToRefresh } from '@/components/ui/pull-to-refresh';

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[110] focus:bg-cyan focus:px-4 focus:py-2 focus:font-semibold focus:text-void">Skip to content</a>
      <SiteHeader />
      <PullToRefresh />
      <main id="main" className="mx-auto w-full max-w-[1760px] flex-1 px-4 py-8 sm:px-6 lg:px-10">{children}</main>
      <FooterSlot><SiteFooter /></FooterSlot>
    </>
  );
}
