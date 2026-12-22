// Admin API: search the players already entered on rosters, so a featured player can be picked instead of retyped.
import { z } from 'zod';
import { adminRoute } from '@/lib/http/handler';
import { findRosterPlayers } from '@/lib/services/top-performers';

export const dynamic = 'force-dynamic';

export const GET = adminRoute(async ({ req }) => ({ players: await findRosterPlayers(z.string().max(60).parse(new URL(req.url).searchParams.get('q') ?? '')) }));
