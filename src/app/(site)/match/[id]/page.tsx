// Public live match page at /match/[id]. Server-renders the current state, then LiveMatchView keeps it live.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { LiveBattleView } from '@/components/battle/live-battle-view';
import { LiveMatchView } from '@/components/match/live-match-view';
import { getLiveMatchState } from '@/lib/services/match-queries';

export const dynamic = 'force-dynamic';

const loadMatch = cache(getLiveMatchState);

// Per-match title and social preview text. loadMatch is cached so metadata and page share one database read.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const state = await loadMatch((await params).id);
  if (!state) return { title: 'Match not found' };
  if (state.kind === 'BATTLE') {
    const leader = state.rows[0];
    const title = state.standalone ? `${state.title ?? state.tournament.name}, ${state.tournament.game}` : `${state.tournament.name}, match ${state.matchNumber}`;
    return { title, description: leader && state.status !== 'UPCOMING' ? `${leader.name} leads with ${leader.totalPoints} points. ${state.aliveCount} of ${state.participantCount} still alive.` : 'Live leaderboard on Vexora Esport.', openGraph: { title, description: 'Live battle-royale leaderboard' } };
  }
  const title = `${state.teamA.name} vs ${state.teamB.name}`;
  const score = state.status === 'UPCOMING' ? 'Starting soon' : `${state.seriesScoreA} - ${state.seriesScoreB}`;
  return {
    title,
    description: `${score}. ${state.tournament.name}, ${state.stage}. Follow every round live on Vexora Esport.`,
    openGraph: { title: `${title} (${score})`, description: `${state.tournament.name}, ${state.stage}` },
  };
}

// The main product page: loads the current match state on the server (404 if unknown) and hands it to the live view.
export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const state = await loadMatch((await params).id);
  if (!state) notFound();
  const origin = process.env.APP_URL ?? 'http://localhost:3000';
  if (state.kind === 'BATTLE') return <LiveBattleView initial={state} fallbackOrigin={origin} />;
  return <LiveMatchView initial={state} fallbackOrigin={origin} />;
}
