// /schedule: all upcoming and in-play matches grouped by day, shown in the viewer's own time zone.
import type { Metadata } from 'next';
import { ScheduleList } from '@/components/home/schedule-list';
import { getScheduleFeed } from '@/lib/services/match-queries';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Schedule', description: 'Upcoming Vexora Esport matches in your local time.' };

// Schedule page; ScheduleList groups matches by day in the viewer's time zone.
export default async function SchedulePage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl font-bold sm:text-5xl">Match schedule</h1>
        <p className="mt-2 text-mute">All times are shown in your local time zone.</p>
      </div>
      <ScheduleList initial={await getScheduleFeed()} />
    </div>
  );
}
