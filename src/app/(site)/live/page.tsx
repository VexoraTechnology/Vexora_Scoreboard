// /live: every match in play, updating in real time.
import type { Metadata } from 'next';
import { LiveBoard } from '@/components/home/live-board';
import { getLiveFeed } from '@/lib/services/match-queries';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Live scores', description: 'Every Vexora Esport match in play, updated the instant the score changes.' };

// Server-renders the initial live feed; LiveBoard then keeps it current in real time.
export default async function LivePage() {
  return <LiveBoard initial={await getLiveFeed()} />;
}
