// Admin area wrapper: keeps every admin URL out of search engines.
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: { default: 'Organiser', template: '%s | Vexora Organiser' }, robots: { index: false, follow: false } };

// Pass-through layout whose only job is the noindex metadata above.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
