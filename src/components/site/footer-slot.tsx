'use client';

// Renders the site footer only on the Rules and About pages.
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const FOOTER_PATHS = new Set(['/rules', '/about']);

export function FooterSlot({ children }: { children: ReactNode }) {
  return FOOTER_PATHS.has(usePathname()) ? children : null;
}
