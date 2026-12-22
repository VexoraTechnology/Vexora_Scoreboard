// Per-mode labels and accent classes (Squad cyan, Duo violet, Solo magenta, Custom gold).
import type { BattleMode } from '@/lib/types';

export const MODE_META: Record<BattleMode, { label: string; plural: string; shape: string; blurb: string; text: string; bg: string; border: string }> = {
  SQUAD: { label: 'Squad', plural: 'squads', shape: '12 squads x 4 players', blurb: 'Twelve squads of four drop in together. Forty-eight players, one champion squad.', text: 'text-cyan', bg: 'bg-cyan', border: 'border-cyan' },
  DUO: { label: 'Duo', plural: 'duos', shape: '24 duos x 2 players', blurb: 'Twenty-four duos fight for placement and eliminations. Forty-eight players, two partners per team.', text: 'text-[#b79bff]', bg: 'bg-violet', border: 'border-violet' },
  SOLO: { label: 'Solo', plural: 'players', shape: '50 solo players', blurb: 'Fifty players, no teammates. Every elimination and every placement is yours alone.', text: 'text-magenta', bg: 'bg-magenta', border: 'border-magenta' },
  CUSTOM: { label: 'Custom', plural: 'teams', shape: 'Custom team size', blurb: 'Your own format: any number of teams, any team size, scored with the same live leaderboard.', text: 'text-gold', bg: 'bg-gold', border: 'border-gold' },
};
