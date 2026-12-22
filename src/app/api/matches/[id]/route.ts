// Public read-only endpoint returning the current state of a match (used by overlays and as a polling fallback).
import { notFound } from '@/lib/errors';
import { publicRoute } from '@/lib/http/handler';
import { getLiveMatchState } from '@/lib/services/match-queries';

export const dynamic = 'force-dynamic';

// Public read-only match state (overlays, polling fallback); contains no organiser data.
export const GET = publicRoute<{ id: string }>(async ({ params }) => {
  const state = await getLiveMatchState(params.id);
  if (!state) throw notFound('Match');
  return state;
});
