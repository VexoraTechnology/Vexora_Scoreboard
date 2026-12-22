// Root layout: self-hosted fonts, global styles, motion provider, the boot loader and the route progress bar.
import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import './globals.css';
import { MotionProvider } from '@/components/motion/provider';
import { AppLoader } from '@/components/ui/fullscreen-loader';
import { RouteProgress } from '@/components/ui/route-progress';

// Evaluated per request so the public URL comes from the runtime environment, not the build machine.
export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(process.env.APP_URL ?? 'http://localhost:3000'),
    title: { default: 'Vexora Esport | Live tournament scores and leaderboards', template: '%s | Vexora Esport' },
    description: 'Follow Vexora Esport tournaments live: squad, duo, solo and head-to-head leaderboards, instant eliminations, standings and schedules.',
    applicationName: 'Vexora Esport',
    openGraph: { type: 'website', siteName: 'Vexora Esport', title: 'Vexora Esport | Live tournament scores and leaderboards', description: 'Live battle-royale and head-to-head esports scores, updated the instant the organiser enters them.' },
  };
}

export const viewport: Viewport = { themeColor: '#04050b', colorScheme: 'dark' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const seen = (await cookies()).has('vx_seen');
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col">
        <MotionProvider>
          <AppLoader skip={seen} />
          <RouteProgress />
          {children}
        </MotionProvider>
      </body>
    </html>
  );
}
