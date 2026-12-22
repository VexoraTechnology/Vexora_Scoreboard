// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MatchCard, MatchRow } from '@/components/match/match-card';
import { MapStrip } from '@/components/match/map-strip';
import { Scoreboard } from '@/components/match/scoreboard';
import { Timeline } from '@/components/match/timeline';
import { StandingsTable } from '@/components/standings/standings-table';
import { AnimatedScore } from '@/components/ui/animated-score';
import { TeamLogo } from '@/components/ui/team-logo';
import { NOVA, IRON, matchState, standingRow, summary } from '../helpers/fixtures';

afterEach(cleanup);

describe('StandingsTable', () => {
  const rows = [
    standingRow({ name: 'Nova Strike', rank: 1, status: 'CHAMPION', points: 9, mapDifference: 4 }),
    standingRow({ name: 'Iron Wolves', rank: 2, status: 'ACTIVE', points: 6, mapDifference: -2 }),
    standingRow({ name: 'Solar Wraiths', rank: 3, status: 'ELIMINATED', isEliminated: true, points: 3, mapDifference: 0 }),
  ];

  it('renders every team in order with its status on the row', () => {
    render(<StandingsTable rows={rows} caption="Cup standings" />);
    const body = screen.getAllByRole('row').slice(1);
    expect(body.map((row) => row.getAttribute('data-status'))).toEqual(['CHAMPION', 'ACTIVE', 'ELIMINATED']);
    expect(within(body[0]!).getByText('Nova Strike')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Cup standings' })).toBeTruthy();
  });

  it('keeps the Eliminated badge outside the dimmed cells so it stays readable', () => {
    render(<StandingsTable rows={rows} caption="Cup standings" />);
    const eliminated = screen.getAllByRole('row').find((row) => row.getAttribute('data-status') === 'ELIMINATED')!;
    const badge = within(eliminated).getAllByText('Eliminated')[0]!;
    expect(badge.closest('.cell')).toBeNull();
    expect(eliminated.querySelectorAll('.cell').length).toBeGreaterThan(5);
  });

  it('marks the champion and formats the map difference with a sign', () => {
    render(<StandingsTable rows={rows} caption="Cup standings" />);
    expect(screen.getAllByText('Champion').length).toBeGreaterThan(0);
    expect(screen.getByText('+4')).toBeTruthy();
    expect(screen.getByText('-2')).toBeTruthy();
  });

  it('shows a friendly message when no team is registered', () => {
    render(<StandingsTable rows={[]} caption="Empty" />);
    expect(screen.getByText('No teams registered yet')).toBeTruthy();
  });
});

describe('AnimatedScore', () => {
  it('exposes the current value to assistive technology and follows score changes', () => {
    const { rerender } = render(<AnimatedScore value={3} label="Nova map score" />);
    expect(screen.getByText('Nova map score 3')).toBeTruthy();
    rerender(<AnimatedScore value={4} label="Nova map score" />);
    expect(screen.getByText('Nova map score 4')).toBeTruthy();
    rerender(<AnimatedScore value={2} label="Nova map score" />);
    expect(screen.getByText('Nova map score 2')).toBeTruthy();
  });
});

describe('TeamLogo', () => {
  it('falls back to a monogram when there is no image or it fails to load', () => {
    const { container, rerender } = render(<TeamLogo name="Nova Strike" tag="NVS" logoUrl={null} />);
    expect(container.textContent).toBe('NVS');
    rerender(<TeamLogo name="Nova Strike" tag="NVS" logoUrl="https://cdn.example.com/x.png" />);
    const image = container.querySelector('img')!;
    expect(image.getAttribute('alt')).toBe('');
    image.dispatchEvent(new Event('error'));
    rerender(<TeamLogo name="Nova Strike" tag="NVS" logoUrl="https://cdn.example.com/x.png" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('NVS');
  });
});

describe('match cards', () => {
  it('shows the series score, current map and LIVE badge for a live match', () => {
    render(<MatchCard match={summary()} />);
    expect(screen.getByText('Live')).toBeTruthy();
    expect(screen.getByText('Map 2 Haven')).toBeTruthy();
    expect(screen.getByText('7 - 3')).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/match/m1');
  });

  it('shows VS and the start time for an upcoming match', () => {
    render(<MatchCard match={summary({ status: 'UPCOMING', currentMap: null, seriesScoreA: 0 })} />);
    expect(screen.getByText('VS')).toBeTruthy();
    expect(document.querySelector('time')?.getAttribute('datetime')).toBe('2026-12-02T15:00:00.000Z');
  });

  it('highlights the winner of a finished match', () => {
    render(<MatchCard match={summary({ status: 'FINISHED', winner: 'B', seriesScoreA: 1, seriesScoreB: 2, currentMap: null })} />);
    expect(screen.getByText('Winner')).toBeTruthy();
    expect(screen.getByText('Iron Wolves won the series')).toBeTruthy();
  });

  it('compact rows show both teams and the score', () => {
    render(<MatchRow match={summary({ status: 'FINISHED', seriesScoreA: 2, seriesScoreB: 0, winner: 'A', currentMap: null })} />);
    expect(screen.getByText('2 - 0')).toBeTruthy();
    expect(screen.getByText('Nova Strike')).toBeTruthy();
    expect(screen.getByText('Iron Wolves')).toBeTruthy();
  });
});

describe('Scoreboard', () => {
  it('shows series and map scores with accessible labels', () => {
    render(<Scoreboard state={matchState()} />);
    expect(screen.getByText('Nova Strike series score 1')).toBeTruthy();
    expect(screen.getByText('Iron Wolves series score 0')).toBeTruthy();
    expect(screen.getByText('Nova Strike map score 7')).toBeTruthy();
    expect(screen.getByText('Best of 3')).toBeTruthy();
    expect(screen.getByText('Haven')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Nova Strike versus Iron Wolves');
  });

  it('shows the winner and "Final" when the match is over', () => {
    render(<Scoreboard state={matchState({ status: 'FINISHED', winner: 'A', seriesScoreA: 2, currentMapNumber: null })} />);
    expect(screen.getByText('Winner')).toBeTruthy();
    expect(screen.getByText('Final')).toBeTruthy();
  });

  it('shows VS before the match starts and a cancelled label when cancelled', () => {
    const { rerender } = render(<Scoreboard state={matchState({ status: 'UPCOMING', currentMapNumber: null })} />);
    expect(screen.getByText('VS')).toBeTruthy();
    rerender(<Scoreboard state={matchState({ status: 'CANCELLED', currentMapNumber: null })} />);
    expect(screen.getByText('Cancelled')).toBeTruthy();
  });
});

describe('MapStrip and Timeline', () => {
  it('marks finished, live and upcoming maps', () => {
    render(<MapStrip state={matchState()} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0]!).getByText('13 - 9')).toBeTruthy();
    expect(within(items[0]!).getByText('NVS won')).toBeTruthy();
    expect(within(items[1]!).getByText('Live')).toBeTruthy();
    expect(within(items[2]!).getByText('Upcoming')).toBeTruthy();
  });

  it('labels unplayed maps as not played once the match is over', () => {
    render(<MapStrip state={matchState({ status: 'FINISHED' })} />);
    // Map 2 (still marked live in this fixture) and map 3 were never completed.
    expect(screen.getAllByText('Not played')).toHaveLength(2);
    expect(screen.queryByText('Upcoming')).toBeNull();
  });

  it('renders timeline events in plain language and an empty state', () => {
    const names = { A: NOVA.name, B: IRON.name };
    const { rerender } = render(<Timeline events={[]} names={names} />);
    expect(screen.getByText(/will appear here/i)).toBeTruthy();
    rerender(
      <Timeline
        names={names}
        events={[{ id: 1, action: 'SCORE_INCREMENT', side: 'B', mapNumber: 2, oldScore: 3, newScore: 4, createdAt: '2026-12-02T15:00:00.000Z' }]}
      />,
    );
    expect(screen.getByText('Iron Wolves scored')).toBeTruthy();
    expect(screen.getByText('Map 2, 3 to 4')).toBeTruthy();
  });
});
