'use client';

// Thin top progress bar: starts when an internal link is clicked and completes when the new page arrives.
import * as m from 'motion/react-m';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export function RouteProgress() {
  const pathname = usePathname();
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => {
    const onClick = (event: MouseEvent): void => {
      const link = (event.target as Element | null)?.closest('a');
      if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || link.target === '_blank') return;
      const url = new URL(link.href, window.location.href);
      if (url.origin === window.location.origin && url.pathname !== window.location.pathname) setPending(url.pathname);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  const active = pending !== null && pending !== pathname;
  return <m.div aria-hidden="true" className="fixed inset-x-0 top-0 z-[90] h-0.5 origin-left bg-gradient-to-r from-cyan via-violet to-magenta" initial={false} animate={{ scaleX: active ? 0.85 : 1, opacity: active ? 1 : 0 }} transition={{ scaleX: { duration: active ? 6 : 0.2, ease: 'easeOut' }, opacity: { duration: 0.3 } }} />;
}
