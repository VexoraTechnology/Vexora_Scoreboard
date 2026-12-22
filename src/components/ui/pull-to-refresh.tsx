'use client';

// Pull-to-refresh for touch devices: drag down from the top to refresh server data and resync the live socket.
import { ArrowDown, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { getSocket } from '@/lib/client/realtime-client';

const THRESHOLD = 70;

export function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<number | null>(null);
  const distance = useRef(0);
  useEffect(() => {
    if (!('ontouchstart' in window)) return;
    document.documentElement.style.overscrollBehaviorY = 'none';
    const onStart = (event: TouchEvent): void => { start.current = window.scrollY <= 0 ? (event.touches[0]?.clientY ?? null) : null; };
    const onMove = (event: TouchEvent): void => {
      if (start.current === null) return;
      const delta = (event.touches[0]?.clientY ?? 0) - start.current;
      distance.current = delta > 0 ? Math.min(delta * 0.5, 96) : 0;
      setPull(distance.current);
    };
    const onEnd = (): void => {
      const reached = distance.current >= THRESHOLD;
      start.current = null;
      distance.current = 0;
      setPull(0);
      if (!reached) return;
      setRefreshing(true);
      router.refresh();
      getSocket().disconnect().connect();
      setTimeout(() => setRefreshing(false), 1100);
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      document.documentElement.style.overscrollBehaviorY = '';
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [router]);
  const visible = refreshing || pull > 8;
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex justify-center transition-transform duration-200" style={{ transform: `translateY(${refreshing ? 18 : Math.max(pull - 36, -60)}px)`, opacity: visible ? 1 : 0 }}>
      <div className="glass flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold">
        {refreshing ? <Loader2 aria-hidden="true" className="size-4 animate-spin text-cyan" /> : <ArrowDown aria-hidden="true" className="size-4 text-cyan transition-transform" style={{ transform: `rotate(${pull >= THRESHOLD ? 180 : 0}deg)` }} />}
        {refreshing ? 'Refreshing...' : pull >= THRESHOLD ? 'Release to refresh' : 'Pull to refresh'}
      </div>
    </div>
  );
}
