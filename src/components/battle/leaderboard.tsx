'use client';

// The live ranked leaderboard. Rows glide to their new position when ranks change, points flip like a counter, eliminated rows fade
// (with a red flash) and sink below alive ones, and #1 carries a gold sweep. Filters, search and toggles run in the browser.
import { ChevronDown, ChevronUp, Minus, Search } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MODE_META } from '@/components/battle/mode-theme';
import { AnimatedScore } from '@/components/ui/animated-score';
import { BoardBadge } from '@/components/ui/status-badge';
import { Switch } from '@/components/ui/switch';
import { TeamLogo } from '@/components/ui/team-logo';
import type { BattleMode, BattleRow, BoardStatus, TournamentBoardRow } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Breakdown { placement: number; elimination: number; bonus: number; penalty: number }
interface LeaderRow { id: string; rank: number; movement: number; name: string; tag: string | null; logoUrl: string | null; avatarUrl: string | null; placement: number | null; played: number; kills: number; points: number; status: BoardStatus; breakdown?: Breakdown }

export const fromBattleRow = (row: BattleRow): LeaderRow => ({ id: row.participantId, rank: row.rank, movement: row.movement, name: row.name, tag: row.tag, logoUrl: row.logoUrl, avatarUrl: row.avatarUrl, placement: row.placement, played: 1, kills: row.kills, points: row.totalPoints, status: row.status, breakdown: { placement: row.placementPoints, elimination: row.killPoints, bonus: row.bonusPoints, penalty: row.penaltyPoints } });
export const fromBoardRow = (row: TournamentBoardRow): LeaderRow => ({ id: row.participantId, rank: row.rank, movement: row.movement, name: row.name, tag: row.tag, logoUrl: row.logoUrl, avatarUrl: row.avatarUrl, placement: row.currentPlacement, played: row.matchesPlayed, kills: row.kills, points: row.totalPoints, status: row.status });

type Filter = 'ALL' | 'ALIVE' | 'ELIMINATED' | 'TOP10';
const isOut = (status: BoardStatus): boolean => status === 'ELIMINATED' || status === 'DISQUALIFIED';

function Movement({ value }: { value: number }) {
  if (value === 0) return <span role="img" className="flex items-center text-mute" aria-label="No change"><Minus aria-hidden="true" className="size-3" /></span>;
  return (
    <m.span key={value} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cn('flex items-center text-xs font-bold', value > 0 ? 'text-alive' : 'text-[#ff7b95]')} role="img" aria-label={`${value > 0 ? 'Up' : 'Down'} ${Math.abs(value)}`}>
      {value > 0 ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
      {Math.abs(value)}
    </m.span>
  );
}

function Row({ row, variant, compact, onSelect }: { row: LeaderRow; variant: 'match' | 'tournament'; compact: boolean; onSelect?: (id: string) => void }) {
  const [seen, setSeen] = useState(row.status);
  const [flash, setFlash] = useState(0);
  if (row.status !== seen) {
    setSeen(row.status);
    if (isOut(row.status)) setFlash((count) => count + 1);
  }
  return (
    <m.div layout="position" id={`lb-row-${row.id}`} role="row" data-status={row.status} data-rank={row.rank} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ layout: { type: 'spring', stiffness: 520, damping: 42 }, duration: 0.25 }} data-breakdown={row.breakdown ? 'true' : undefined} className={cn('lb-row lb-grid px-3 sm:px-4', compact ? 'py-2' : 'py-3.5', onSelect && 'cursor-pointer')} onClick={onSelect ? () => onSelect(row.id) : undefined}>
      {flash > 0 && <m.span key={flash} aria-hidden="true" className="pointer-events-none absolute inset-0 bg-live" initial={{ opacity: 0.6 }} animate={{ opacity: 0 }} transition={{ duration: 1.3 }} />}
      <div role="cell" className="lb-cell flex items-center gap-1.5">
        <span className="score-num w-9 text-center text-3xl sm:text-4xl">{row.rank}</span>
        <Movement value={row.movement} />
      </div>
      <div role="cell" className="flex min-w-0 items-center gap-3">
        <span className="lb-cell flex min-w-0 items-center gap-3">
          <TeamLogo name={row.name} tag={row.tag ?? undefined} logoUrl={row.avatarUrl ?? row.logoUrl} size={compact ? 36 : 46} hex className="lb-logo" />
          <span className="min-w-0">
            <span className="block truncate font-display text-xl font-bold uppercase leading-tight sm:text-2xl">{row.name}</span>
            <span className="block truncate text-sm text-mute md:hidden">{row.kills} kills, {variant === 'match' ? `place ${row.placement ?? '-'}` : `${row.played} played`}{row.breakdown && row.breakdown.penalty > 0 ? `, -${row.breakdown.penalty} penalty` : ''}</span>
            {row.tag && <span className="hidden truncate text-sm text-mute md:block">{row.tag}</span>}
          </span>
        </span>
      </div>
      {row.breakdown ? (
        <>
          <div role="cell" className="lb-cell hidden text-center font-display text-2xl font-bold md:block" title={row.placement ? `Placed #${row.placement}` : undefined}>{row.breakdown.placement}</div>
          <div role="cell" className="lb-cell hidden text-center font-display text-2xl font-bold md:block">{row.breakdown.elimination}</div>
          <div role="cell" className={cn('lb-cell hidden text-center font-display text-2xl font-bold md:block', row.breakdown.bonus === 0 && 'text-mute')}>{row.breakdown.bonus > 0 ? `+${row.breakdown.bonus}` : row.breakdown.bonus}</div>
          <div role="cell" className={cn('lb-cell hidden text-center font-display text-2xl font-bold md:block', row.breakdown.penalty > 0 ? 'text-[#ff7b95]' : 'text-mute')}>{row.breakdown.penalty > 0 ? `-${row.breakdown.penalty}` : 0}</div>
        </>
      ) : (
        <>
          <div role="cell" className="lb-cell hidden text-center font-display text-2xl font-bold md:block">{variant === 'match' ? (row.placement ? `#${row.placement}` : '-') : row.played}</div>
          <div role="cell" className="lb-cell hidden text-center font-display text-2xl font-bold md:block">{row.kills}</div>
        </>
      )}
      <div role="cell" className="lb-cell text-right"><AnimatedScore value={row.points} label={`${row.name} points`} className={cn('text-3xl sm:text-4xl', row.rank === 1 && !isOut(row.status) && 'text-gold')} /></div>
      <div role="cell" className="hidden md:block"><BoardBadge status={row.status} /></div>
      <div className="col-span-3 md:hidden" aria-hidden={false}><BoardBadge status={row.status} className="mt-1" /></div>
    </m.div>
  );
}

export function Leaderboard({ rows, mode, variant, caption, onSelect }: { rows: LeaderRow[]; mode: BattleMode; variant: 'match' | 'tournament'; caption: string; onSelect?: (id: string) => void }) {
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [follow, setFollow] = useState(false);
  const [compact, setCompact] = useState(false);
  const meta = MODE_META[mode];
  const counts = useMemo(() => ({ ALL: rows.length, ALIVE: rows.filter((row) => !isOut(row.status)).length, ELIMINATED: rows.filter((row) => isOut(row.status)).length, TOP10: Math.min(10, rows.length) }), [rows]);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter((row) => (filter === 'ALL' || (filter === 'ALIVE' && !isOut(row.status)) || (filter === 'ELIMINATED' && isOut(row.status)) || (filter === 'TOP10' && row.rank <= 10)) && (term === '' || row.name.toLowerCase().includes(term) || (row.tag ?? '').toLowerCase().includes(term)));
  }, [rows, filter, query]);

  const leader = rows[0]?.id;
  const lastLeader = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (follow && leader && lastLeader.current !== leader) document.getElementById(`lb-row-${leader}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    lastLeader.current = follow ? leader : undefined;
  }, [follow, leader]);

  const tabs: Array<{ key: Filter; label: string }> = [{ key: 'ALL', label: 'All' }, { key: 'ALIVE', label: 'Alive' }, { key: 'ELIMINATED', label: 'Eliminated' }, { key: 'TOP10', label: 'Top 10' }];
  return (
    <section aria-label={caption} data-mode={mode} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div role="tablist" aria-label="Filter leaderboard" className="no-scrollbar flex max-w-full shrink-0 gap-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button key={tab.key} role="tab" type="button" aria-selected={filter === tab.key} onClick={() => setFilter(tab.key)} className={cn('relative whitespace-nowrap px-4 py-2 font-display text-lg font-bold uppercase tracking-wide transition-colors', filter === tab.key ? 'text-void' : 'text-ice hover:text-cyan')}>
              {filter === tab.key && <m.span layoutId={`lb-tab-${caption}`} className={cn('absolute inset-0 slash', meta.bg)} transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
              <span className="relative">{tab.label} <span className={filter === tab.key ? undefined : 'opacity-70'}>{counts[tab.key]}</span></span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Search the leaderboard</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mute" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search team" className="input pl-9" />
          </label>
          <Switch checked={follow} onChange={setFollow} label="Follow leader" />
          <Switch checked={compact} onChange={setCompact} label="Compact" />
        </div>
      </div>
      <div className="hud">
        <div role="table" aria-label={caption} className="overflow-hidden">
          <div role="rowgroup" className="sticky top-[var(--header-h)] z-10 border-b border-white/10 bg-void/90 backdrop-blur-md">
            <div role="row" data-breakdown={rows[0]?.breakdown ? 'true' : undefined} className="lb-grid px-3 py-2.5 font-display text-sm font-bold uppercase tracking-widest text-mute sm:px-4">
              <div role="columnheader">Rank</div>
              <div role="columnheader">Team</div>
              {rows[0]?.breakdown ? (
                <>
                  <div role="columnheader" className="hidden text-center md:block">Place pts</div>
                  <div role="columnheader" className="hidden text-center md:block">Elim pts</div>
                  <div role="columnheader" className="hidden text-center md:block">Bonus</div>
                  <div role="columnheader" className="hidden text-center md:block">Penalty</div>
                </>
              ) : (
                <>
                  <div role="columnheader" className="hidden text-center md:block">{variant === 'match' ? 'Place' : 'Played'}</div>
                  <div role="columnheader" className="hidden text-center md:block">Kills</div>
                </>
              )}
              <div role="columnheader" className="text-right">Points</div>
              <div role="columnheader" className="hidden md:block">Status</div>
            </div>
          </div>
          <div role="rowgroup">
            <AnimatePresence initial={false}>
              {visible.map((row) => <Row key={row.id} row={row} variant={variant} compact={compact} onSelect={onSelect} />)}
            </AnimatePresence>
            {visible.length === 0 && <p className="px-4 py-10 text-center text-mute">{rows.length === 0 ? 'No participants yet.' : 'Nothing matches this filter.'}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
