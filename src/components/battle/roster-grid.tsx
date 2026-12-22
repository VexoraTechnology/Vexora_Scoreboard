'use client';

// Roster cards: hex avatars, tag, region and players; hovering or focusing a card reveals its live stats.
import { useState } from 'react';
import { MODE_META } from '@/components/battle/mode-theme';
import { ParticipantModal } from '@/components/battle/participant-modal';
import { Reveal } from '@/components/motion/reveal';
import { TeamLogo } from '@/components/ui/team-logo';
import type { BattleMode, PublicParticipantDTO, TournamentBoardRow } from '@/lib/types';
import { cn } from '@/lib/utils';

export function RosterGrid({ participants, rows, mode }: { participants: PublicParticipantDTO[]; rows: TournamentBoardRow[]; mode: BattleMode }) {
  const [selected, setSelected] = useState<string | null>(null);
  const meta = MODE_META[mode];
  const byId = new Map(rows.map((row) => [row.participantId, row]));
  if (participants.length === 0) return <p className="text-mute">The roster will be announced soon.</p>;
  return (
    <>
      <ul className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3', mode === 'SOLO' && '2xl:grid-cols-4')}>
        {participants.map((participant, index) => {
          const row = byId.get(participant.id);
          return (
            <li key={participant.id}>
              <Reveal delay={Math.min(index, 8) * 0.04}>
                <button type="button" data-mode={mode} onClick={() => setSelected(participant.id)} className="hud hud-mode lift group block w-full text-left">
                  <span className="block p-4">
                    <span className="flex items-center gap-3">
                      <TeamLogo name={participant.name} tag={participant.tag ?? undefined} logoUrl={participant.avatarUrl ?? participant.logoUrl} size={56} hex />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-2xl font-bold uppercase leading-tight">{participant.name}</span>
                        <span className={cn('block truncate text-sm', meta.text)}>{[participant.tag, participant.region].filter(Boolean).join(', ') || meta.label}</span>
                      </span>
                    </span>
                                        <span className="mt-3 grid max-h-0 grid-cols-3 gap-2 overflow-hidden text-center opacity-0 transition-all duration-300 group-focus-visible:mt-4 group-focus-visible:max-h-20 group-focus-visible:opacity-100 group-hover:mt-4 group-hover:max-h-20 group-hover:opacity-100">
                      {([['Rank', row ? `#${row.rank}` : '-'], ['Points', row?.totalPoints ?? 0], ['Kills', row?.kills ?? 0]] as const).map(([label, value]) => (
                        <span key={label} className="glass block px-2 py-1"><span className="block text-xs uppercase tracking-widest text-mute">{label}</span><span className="score-num block text-2xl">{value}</span></span>
                      ))}
                    </span>
                  </span>
                </button>
              </Reveal>
            </li>
          );
        })}
      </ul>
      <ParticipantModal row={byId.get(selected ?? '') ?? null} onClose={() => setSelected(null)} />
    </>
  );
}
