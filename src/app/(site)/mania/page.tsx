// /mania: Monthly and Weekly Mania tournaments with the teams that qualified (team name and logo only, never players).
import type { Metadata } from 'next';
import { PageTitle } from '@/components/site/page-title';
import { RevealGroup } from '@/components/site/reveal-group';
import { TeamLogo } from '@/components/ui/team-logo';
import { listManias } from '@/lib/services/mania';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Monthly and Weekly Mania', description: 'The teams that qualified for every Vexora Esport Monthly Mania and Weekly Mania.' };

const dates = (start: string | null, end: string | null): string | null => {
  const fmt = (value: string): string => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
  if (start && end) return start === end ? fmt(start) : `${fmt(start)} to ${fmt(end)}`;
  return start ? `From ${fmt(start)}` : end ? `Until ${fmt(end)}` : null;
};

export default async function ManiaPage() {
  const tournaments = await listManias();
  return (
    <div className="space-y-10">
      <header>
        <PageTitle text="Monthly and Weekly Mania" className="text-4xl font-bold sm:text-6xl" />
        <p className="mt-2 max-w-2xl text-mute">Every team that has qualified, tournament by tournament.</p>
      </header>
      {tournaments.length === 0 && <p className="border border-dashed border-edge-hi px-4 py-12 text-center text-mute">No Mania tournaments have been announced yet. Check back soon.</p>}
      {tournaments.map((mania) => {
        const when = dates(mania.startDate, mania.endDate);
        return (
          <section key={mania.id} aria-labelledby={`mania-${mania.id}`} className="hud">
            <div className="space-y-6 p-5 sm:p-8">
              <div>
                <p className="flex flex-wrap items-center gap-3"><span className="chip border-gold/60 text-gold">{mania.type}</span>{when && <span className="text-mute">{when}</span>}</p>
                <h2 id={`mania-${mania.id}`} className="mt-2 text-4xl sm:text-5xl">{mania.name}</h2>
                {mania.description && <p className="mt-2 max-w-3xl text-lg text-mute">{mania.description}</p>}
              </div>
              <div>
                <h3 className="mb-4 text-2xl">Qualified teams <span className="text-mute">({mania.teams.length})</span></h3>
                {mania.teams.length === 0 ? <p className="text-mute">The qualified teams will be listed here.</p> : (
                  <RevealGroup as="ul" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                    {mania.teams.map((team) => (
                      <li key={team.id} data-reveal className="glass flex flex-col items-center gap-3 px-3 py-5 text-center">
                        <TeamLogo name={team.teamName} logoUrl={team.logoUrl} size={72} hex />
                        <span className="w-full truncate font-display text-xl font-bold uppercase leading-tight">{team.teamName}</span>
                      </li>
                    ))}
                  </RevealGroup>
                )}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
