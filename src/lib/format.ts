// Presentation helpers shared by server and client components. All formatting is explicit about locale and time zone
// so server-rendered HTML and the hydrated client render the same text.
import type { MatchFormat, MatchStatus, TimelineEventDTO } from '@/lib/types';

// Human label for a format, for example Best of 3.
export const matchFormatLabel = (_format: MatchFormat, bestOf: number): string => `Best of ${bestOf}`;

export const MATCH_STATUS_LABEL: Record<MatchStatus, string> = {
  DRAFT: 'Draft',
  UPCOMING: 'Upcoming',
  LIVE: 'Live',
  PAUSED: 'Paused',
  FINISHED: 'Finished',
  CANCELLED: 'Cancelled',
};

const LOCALE = 'en-GB';

// Calendar dates (tournament start/end) are stored as plain dates, so they are rendered in UTC to avoid day shifts.
function formatDateOnly(isoDate: string): string {
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${isoDate.slice(0, 10)}T00:00:00Z`),
  );
}

// Tournament date range without time zone drift.
export function formatDateRange(start: string, end: string): string {
  return start.slice(0, 10) === end.slice(0, 10) ? formatDateOnly(start) : `${formatDateOnly(start)} to ${formatDateOnly(end)}`;
}

// Weekday, day, time and zone abbreviation in a given time zone.
export function formatDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
    timeZoneName: 'short',
  }).format(new Date(iso));
}

// 24-hour HH:mm in a given time zone.
export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(new Date(iso));
}

// Long day heading for the schedule.
export function formatDayHeading(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(new Date(iso));
}

// Stable key used to group matches by calendar day in a given time zone.
export function dayKey(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(iso));
}

// Prize pool text, or a placeholder until announced.
export function formatPrizePool(value: string | null): string {
  return value && value.trim() ? value : 'To be announced';
}

interface EventText {
  title: string;
  detail: string | null;
}

// Human-readable text for a timeline entry; `names` maps the side letters to team names.
export function describeEvent(event: TimelineEventDTO, names: { A: string; B: string }): EventText {
  const team = event.side ? names[event.side] : '';
  const map = event.mapNumber ? `Map ${event.mapNumber}` : '';
  const change = event.oldScore !== null && event.newScore !== null ? `${event.oldScore} to ${event.newScore}` : null;
  switch (event.action) {
    case 'START_MATCH':
      return { title: 'Match started', detail: map || null };
    case 'PAUSE_MATCH':
      return { title: 'Match paused', detail: null };
    case 'RESUME_MATCH':
      return { title: 'Match resumed', detail: null };
    case 'SCORE_INCREMENT':
      return { title: `${team} scored`, detail: [map, change].filter(Boolean).join(', ') || null };
    case 'SCORE_DECREMENT':
      return { title: `${team} score reduced`, detail: [map, change].filter(Boolean).join(', ') || null };
    case 'SCORE_SET':
      return { title: `${team} score corrected`, detail: [map, change].filter(Boolean).join(', ') || null };
    case 'SELECT_MAP':
      return { title: `${map} is now live`, detail: null };
    case 'END_MAP':
      return { title: `${team} won ${map.toLowerCase()}`, detail: event.newScore !== null ? `Series wins: ${event.newScore}` : null };
    case 'FINISH_MATCH':
      return { title: `${team} won the match`, detail: null };
    case 'CANCEL_MATCH':
      return { title: 'Match cancelled', detail: null };
  }
}
