'use client';

// Tournament list with a "New tournament" dialog. After creating, the organiser lands on the tournament's manage page to add teams.
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TournamentForm } from '@/components/admin/tournament-form';
import { TournamentStatusChip } from '@/components/tournament/tournament-card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDateRange } from '@/lib/format';
import type { TournamentBrief } from '@/lib/types';

// Tournament table with a create dialog that continues on the new tournament's page.
export function TournamentManager({ tournaments, autoOpen }: { tournaments: TournamentBrief[]; autoOpen: boolean }) {
  const router = useRouter();
  const [creating, setCreating] = useState(autoOpen);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold sm:text-4xl">Tournaments</h1>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" className="size-4" />
          New tournament
        </button>
      </div>

      {tournaments.length === 0 ? (
        <EmptyState title="No tournaments yet">Create your first tournament, then add teams and schedule matches.</EmptyState>
      ) : (
        <div className="hud">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left">
              <caption className="sr-only">All tournaments</caption>
              <thead>
                <tr className="border-b border-edge text-sm text-mute">
                  <th scope="col" className="px-4 py-3 font-semibold">Tournament</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Game</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Dates</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Teams</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {tournaments.map((tournament) => (
                  <tr key={tournament.id} className="border-b border-edge/70 last:border-b-0">
                    <td className="px-4 py-3 font-display font-semibold">{tournament.name}</td>
                    <td className="px-4 py-3 text-mute">{tournament.game}</td>
                    <td className="px-4 py-3 text-mute">{formatDateRange(tournament.startDate, tournament.endDate)}</td>
                    <td className="px-4 py-3 tabular-nums">{tournament.teamCount}</td>
                    <td className="px-4 py-3">
                      <TournamentStatusChip status={tournament.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/admin/tournaments/${tournament.id}`} className="btn btn-primary btn-sm">
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Dialog open={creating} onClose={() => setCreating(false)} title="New tournament" description="Add the basics now; you can register teams on the next screen.">
        <TournamentForm
          onCancel={() => setCreating(false)}
          onDone={(created) => {
            setCreating(false);
            router.push(`/admin/tournaments/${created.id}`);
          }}
        />
      </Dialog>
    </div>
  );
}
