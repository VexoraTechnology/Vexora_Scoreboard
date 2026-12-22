'use client';

// Full-screen branded loader. AppLoader shows it once per 30 minutes while the app boots; FullscreenLoader also covers long admin actions.
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import Image from 'next/image';
import { useEffect, useState } from 'react';

export function FullscreenLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-void">
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(600px_400px_at_50%_45%,rgb(139_92_255/0.28),transparent_70%)]" />
      <m.div animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 1.8, repeat: Infinity }}>
        <Image src="/logo.png" alt="" width={720} height={720} unoptimized priority className="relative w-44 drop-shadow-[0_0_30px_rgba(139,92,255,0.6)]" />
      </m.div>
      <div aria-hidden="true" className="relative h-1 w-48 overflow-hidden bg-white/10">
        <m.div className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-cyan via-violet to-magenta" animate={{ x: ['-100%', '220%'] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }} />
      </div>
      <p className="relative text-sm font-semibold uppercase tracking-[0.3em] text-mute">{label}</p>
    </div>
  );
}

export function AppLoader({ skip }: { skip: boolean }) {
  const [done, setDone] = useState(skip);
  useEffect(() => {
    if (skip) return;
    const timer = setTimeout(() => {
      document.cookie = 'vx_seen=1; Path=/; Max-Age=1800; SameSite=Lax';
      setDone(true);
    }, 1100);
    return () => clearTimeout(timer);
  }, [skip]);
  return (
    <AnimatePresence>
      {!done && (
        <m.div key="boot" exit={{ opacity: 0 }} transition={{ duration: 0.45 }} className="fixed inset-0 z-[100]">
          <FullscreenLoader label="Loading Vexora Esport" />
        </m.div>
      )}
    </AnimatePresence>
  );
}
