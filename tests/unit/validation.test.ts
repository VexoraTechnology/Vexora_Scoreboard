import { describe, expect, it } from 'vitest';
import {
  loginSchema,
  matchActionSchema,
  matchCreateSchema,
  standingUpdateSchema,
  teamCreateSchema,
  tournamentCreateSchema,
  tournamentTeamsSchema,
} from '@/lib/validation/schemas';

const tournament = { name: 'Vexora Cup', game: 'Valorant', format: 'GROUP_STAGE', startDate: '2026-12-01', endDate: '2026-12-05' };

describe('tournament schema', () => {
  it('applies defaults', () => {
    const parsed = tournamentCreateSchema.parse(tournament);
    expect(parsed).toMatchObject({ status: 'UPCOMING', pointsPerWin: 3 });
  });

  it('rejects an end date before the start date and unknown keys', () => {
    expect(tournamentCreateSchema.safeParse({ ...tournament, endDate: '2026-11-30' }).success).toBe(false);
    expect(tournamentCreateSchema.safeParse({ ...tournament, hacked: true }).success).toBe(false);
  });

  it('rejects invalid dates and enum values', () => {
    expect(tournamentCreateSchema.safeParse({ ...tournament, startDate: '2026-13-40' }).success).toBe(false);
    expect(tournamentCreateSchema.safeParse({ ...tournament, format: 'KNOCKOUT' }).success).toBe(false);
  });

  it('only accepts https or uploaded logos', () => {
    const ok = (logoUrl: string) => tournamentCreateSchema.safeParse({ ...tournament, logoUrl }).success;
    expect(ok('https://cdn.example.com/logo.png')).toBe(true);
    expect(ok('/media/123e4567-e89b-12d3-a456-426614174000.png')).toBe(true);
    expect(ok('http://cdn.example.com/logo.png')).toBe(false);
    expect(ok('javascript:alert(1)')).toBe(false);
    expect(ok('/media/../../etc/passwd')).toBe(false);
    expect(ok('data:image/png;base64,AAAA')).toBe(false);
  });
});

describe('team schema', () => {
  it('normalises the tag to upper case and validates social links', () => {
    const parsed = teamCreateSchema.parse({
      name: 'Nova Strike',
      tag: 'nvs',
      region: 'India',
      socialLinks: { twitter: 'https://x.com/nova', discord: 'https://discord.gg/abc' },
    });
    expect(parsed.tag).toBe('NVS');
    expect(parsed.status).toBe('ACTIVE');
  });

  it('rejects malformed tags and non-http social links', () => {
    const base = { name: 'Nova Strike', region: 'India' };
    expect(teamCreateSchema.safeParse({ ...base, tag: 'N' }).success).toBe(false);
    expect(teamCreateSchema.safeParse({ ...base, tag: 'N V S' }).success).toBe(false);
    expect(teamCreateSchema.safeParse({ ...base, tag: 'NVS', socialLinks: { twitter: 'javascript:alert(1)' } }).success).toBe(false);
    expect(teamCreateSchema.safeParse({ ...base, tag: 'NVS', socialLinks: { myspace: 'https://x.y' } }).success).toBe(false);
  });
});

describe('match schemas', () => {
  const base = { tournamentId: 't1', teamAId: 'a', teamBId: 'b', scheduledAt: '2026-12-02T15:00:00.000Z' };

  it('applies defaults and normalises map names', () => {
    const parsed = matchCreateSchema.parse({ ...base, mapNames: ['Bind', '  ', null] });
    expect(parsed).toMatchObject({ stage: 'Group Stage', format: 'BO3', mapNames: ['Bind', null, null] });
  });

  it('requires two different teams', () => {
    expect(matchCreateSchema.safeParse({ ...base, teamBId: 'a' }).success).toBe(false);
  });

  it('requires an odd map count for custom formats', () => {
    expect(matchCreateSchema.safeParse({ ...base, format: 'CUSTOM' }).success).toBe(false);
    expect(matchCreateSchema.safeParse({ ...base, format: 'CUSTOM', bestOf: 4 }).success).toBe(false);
    expect(matchCreateSchema.safeParse({ ...base, format: 'CUSTOM', bestOf: 7 }).success).toBe(true);
  });

  it('accepts only Twitch or YouTube stream links', () => {
    expect(matchCreateSchema.safeParse({ ...base, streamUrl: 'https://twitch.tv/vexora' }).success).toBe(true);
    expect(matchCreateSchema.safeParse({ ...base, streamUrl: 'https://example.com/live' }).success).toBe(false);
  });

  it('validates the scheduled time', () => {
    expect(matchCreateSchema.safeParse({ ...base, scheduledAt: 'tomorrow' }).success).toBe(false);
    expect(matchCreateSchema.safeParse({ ...base, scheduledAt: '2026-12-02T20:30:00+05:30' }).success).toBe(true);
  });
});

describe('match action schema', () => {
  it('accepts every documented action', () => {
    const valid = [
      { type: 'START_MATCH' },
      { type: 'SCORE_INCREMENT', side: 'A' },
      { type: 'SCORE_DECREMENT', side: 'B' },
      { type: 'SCORE_SET', side: 'A', score: 12 },
      { type: 'SELECT_MAP', mapNumber: 2 },
      { type: 'END_MAP', winner: 'B' },
      { type: 'FINISH_MATCH' },
      { type: 'FINISH_MATCH', winner: 'A' },
      { type: 'UNDO' },
    ];
    for (const action of valid) expect(matchActionSchema.safeParse(action).success, JSON.stringify(action)).toBe(true);
  });

  it('rejects malformed actions', () => {
    const invalid = [
      { type: 'DROP_TABLE' },
      { type: 'SCORE_INCREMENT' },
      { type: 'SCORE_INCREMENT', side: 'C' },
      { type: 'SCORE_SET', side: 'A', score: -3 },
      { type: 'SCORE_SET', side: 'A', score: 1.5 },
      { type: 'SCORE_SET', side: 'A', score: 5000 },
      { type: 'END_MAP' },
      { type: 'START_MATCH', extra: 1 },
    ];
    for (const action of invalid) expect(matchActionSchema.safeParse(action).success, JSON.stringify(action)).toBe(false);
  });
});

describe('other schemas', () => {
  it('standing edits need at least one field and valid numbers', () => {
    expect(standingUpdateSchema.safeParse({}).success).toBe(false);
    expect(standingUpdateSchema.safeParse({ wins: -1 }).success).toBe(false);
    expect(standingUpdateSchema.safeParse({ isEliminated: true, points: -3 }).success).toBe(true);
  });

  it('team registration rejects duplicate ids', () => {
    expect(tournamentTeamsSchema.safeParse({ teamIds: ['a', 'a'] }).success).toBe(false);
    expect(tournamentTeamsSchema.safeParse({ teamIds: ['a', 'b'] }).success).toBe(true);
  });

  it('login normalises the email', () => {
    expect(loginSchema.parse({ email: '  Organiser@Vexora.TEST ', password: 'x' }).email).toBe('organiser@vexora.test');
    expect(loginSchema.safeParse({ email: 'nope', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});
