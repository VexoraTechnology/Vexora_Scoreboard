// Request validation for every API route and socket event. Schemas are strict: unknown keys are rejected so typos
// surface as clear 400 errors instead of being silently ignored.
import { z } from 'zod';
import { MAX_MAPS, MAX_SCORE } from '@/lib/domain/match-rules';
import { parseStreamUrl } from '@/lib/stream';
import { BATTLE_MODES, MATCH_FORMATS, TEAM_STATUSES, TOURNAMENT_FORMATS, TOURNAMENT_MODES, TOURNAMENT_STATUSES } from '@/lib/types';

// Shape of an id accepted from clients (cuid-like).
export const idSchema = z
  .string()
  .min(1, 'An id is required')
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, 'Invalid id');

const text = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, min === 1 ? `${label} is required` : `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const sideSchema = z.enum(['A', 'B']);

// Logos are either files uploaded through this app (/media/<uuid>.<ext>) or an external https image.
const logoUrlSchema = z.union([
  z.string().regex(/^\/media\/[0-9a-f-]{36}\.(?:png|jpg|webp|gif)$/, 'Invalid logo path'),
  z.url({ protocol: /^https$/, error: 'Logo URL must start with https://' }).max(500),
]);

const socialUrl = z.url({ protocol: /^https?$/, error: 'Enter a full link starting with https://' }).max(300);

// Allowed social platforms; every link must be http(s).
export const socialLinksSchema = z.strictObject({
  website: socialUrl.optional(),
  twitter: socialUrl.optional(),
  instagram: socialUrl.optional(),
  youtube: socialUrl.optional(),
  twitch: socialUrl.optional(),
  discord: socialUrl.optional(),
  facebook: socialUrl.optional(),
});

// Only links the stream parser understands are accepted.
const streamUrlSchema = z
  .url({ protocol: /^https?$/, error: 'Enter a full link starting with https://' })
  .max(300)
  .refine((value) => parseStreamUrl(value) !== null, {
    error: 'Use a Twitch channel/video link or a YouTube video, live or /channel/UC... link.',
  });

const dateOnly = z.iso.date({ error: 'Enter a valid date' });

const tournamentShape = {
  name: text(3, 80, 'Name'),
  game: text(2, 60, 'Game'),
  format: z.enum(TOURNAMENT_FORMATS),
  startDate: dateOnly,
  endDate: dateOnly,
  prizePool: z.string().trim().max(40, 'Prize pool must be at most 40 characters').nullable(),
  status: z.enum(TOURNAMENT_STATUSES),
  rules: z.string().trim().max(5000, 'Rules must be at most 5000 characters').nullable(),
  logoUrl: logoUrlSchema.nullable(),
  pointsPerWin: z.number().int().min(0).max(100),
};

const endAfterStart = { error: 'End date must be on or after the start date', path: ['endDate'] };

// New tournament input with defaults and a date-order check.
export const tournamentCreateSchema = z
  .strictObject({
    name: tournamentShape.name,
    game: tournamentShape.game,
    format: tournamentShape.format,
    startDate: tournamentShape.startDate,
    endDate: tournamentShape.endDate,
    prizePool: tournamentShape.prizePool.optional(),
    status: tournamentShape.status.default('UPCOMING'),
    rules: tournamentShape.rules.optional(),
    logoUrl: tournamentShape.logoUrl.optional(),
    pointsPerWin: tournamentShape.pointsPerWin.default(3),
    mode: z.enum(TOURNAMENT_MODES).default('VERSUS'),
  })
  .refine((value) => value.endDate >= value.startDate, endAfterStart);

// Partial tournament update, including the champion selection.
export const tournamentUpdateSchema = z
  .strictObject({
    name: tournamentShape.name.optional(),
    game: tournamentShape.game.optional(),
    format: tournamentShape.format.optional(),
    startDate: tournamentShape.startDate.optional(),
    endDate: tournamentShape.endDate.optional(),
    prizePool: tournamentShape.prizePool.optional(),
    status: tournamentShape.status.optional(),
    rules: tournamentShape.rules.optional(),
    logoUrl: tournamentShape.logoUrl.optional(),
    pointsPerWin: tournamentShape.pointsPerWin.optional(),
    championTeamId: idSchema.nullable().optional(),
  })
  .refine((value) => !value.startDate || !value.endDate || value.endDate >= value.startDate, endAfterStart);

// The full list of team ids to register (no duplicates).
export const tournamentTeamsSchema = z.strictObject({
  teamIds: z
    .array(idSchema)
    .max(128)
    .refine((ids) => new Set(ids).size === ids.length, { error: 'Each team can only be selected once' }),
});

const teamShape = {
  name: text(2, 60, 'Team name'),
  tag: z
    .string()
    .trim()
    .min(2, 'Tag must be at least 2 characters')
    .max(6, 'Tag must be at most 6 characters')
    .regex(/^[A-Za-z0-9]+$/, 'Tag can only contain letters and numbers')
    .transform((value) => value.toUpperCase()),
  region: text(1, 40, 'Region'),
  logoUrl: logoUrlSchema.nullable(),
  socialLinks: socialLinksSchema,
  status: z.enum(TEAM_STATUSES),
};

// New team input; the tag is normalised to upper case.
export const teamCreateSchema = z.strictObject({
  name: teamShape.name,
  tag: teamShape.tag,
  region: teamShape.region,
  logoUrl: teamShape.logoUrl.optional(),
  socialLinks: teamShape.socialLinks.optional(),
  status: teamShape.status.default('ACTIVE'),
});

// Partial team update.
export const teamUpdateSchema = z.strictObject({
  name: teamShape.name.optional(),
  tag: teamShape.tag.optional(),
  region: teamShape.region.optional(),
  logoUrl: teamShape.logoUrl.optional(),
  socialLinks: teamShape.socialLinks.optional(),
  status: teamShape.status.optional(),
});

const mapName = z.union([
  z.null(),
  z
    .string()
    .trim()
    .max(40, 'Map names must be at most 40 characters')
    .transform((value) => (value === '' ? null : value)),
]);

const matchShape = {
  stage: text(1, 60, 'Stage'),
  format: z.enum(MATCH_FORMATS),
  bestOf: z.number().int().min(1).max(MAX_MAPS),
  scheduledAt: z.iso.datetime({ offset: true, error: 'Enter a valid date and time' }),
  streamUrl: streamUrlSchema.nullable(),
  mapNames: z.array(mapName).max(MAX_MAPS),
};

// New match input: different teams, an odd map count for custom formats.
export const matchCreateSchema = z
  .strictObject({
    tournamentId: idSchema,
    teamAId: idSchema,
    teamBId: idSchema,
    stage: matchShape.stage.default('Group Stage'),
    format: matchShape.format.default('BO3'),
    bestOf: matchShape.bestOf.optional(),
    scheduledAt: matchShape.scheduledAt,
    streamUrl: matchShape.streamUrl.optional(),
    mapNames: matchShape.mapNames.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.teamAId === value.teamBId) {
      ctx.addIssue({ code: 'custom', path: ['teamBId'], message: 'Choose two different teams.' });
    }
    if (value.format === 'CUSTOM' && (value.bestOf === undefined || value.bestOf % 2 === 0)) {
      ctx.addIssue({ code: 'custom', path: ['bestOf'], message: 'Custom formats need an odd number of maps (1, 3, 5 ...).' });
    }
  });

// Partial match update; cross-field rules are checked against the stored match in the service.
export const matchUpdateSchema = z
  .strictObject({
    teamAId: idSchema.optional(),
    teamBId: idSchema.optional(),
    stage: matchShape.stage.optional(),
    format: matchShape.format.optional(),
    bestOf: matchShape.bestOf.optional(),
    scheduledAt: matchShape.scheduledAt.optional(),
    streamUrl: matchShape.streamUrl.optional(),
    mapNames: matchShape.mapNames.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { error: 'Provide at least one field to update.' });

// Discriminated union of every scoring action; unknown actions or extra fields are rejected.
export const matchActionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('START_MATCH') }),
  z.strictObject({ type: z.literal('PAUSE_MATCH') }),
  z.strictObject({ type: z.literal('RESUME_MATCH') }),
  z.strictObject({ type: z.literal('SCORE_INCREMENT'), side: sideSchema }),
  z.strictObject({ type: z.literal('SCORE_DECREMENT'), side: sideSchema }),
  z.strictObject({ type: z.literal('SCORE_SET'), side: sideSchema, score: z.number().int().min(0).max(MAX_SCORE) }),
  z.strictObject({ type: z.literal('SELECT_MAP'), mapNumber: z.number().int().min(1).max(MAX_MAPS) }),
  z.strictObject({ type: z.literal('END_MAP'), winner: sideSchema }),
  z.strictObject({ type: z.literal('FINISH_MATCH'), winner: sideSchema.optional() }),
  z.strictObject({ type: z.literal('CANCEL_MATCH') }),
  z.strictObject({ type: z.literal('UNDO') }),
]);

export type MatchActionInput = z.infer<typeof matchActionSchema>;

// Manual standings edit; at least one field is required.
export const standingUpdateSchema = z
  .strictObject({
    matchesPlayed: z.number().int().min(0).max(999).optional(),
    wins: z.number().int().min(0).max(999).optional(),
    losses: z.number().int().min(0).max(999).optional(),
    points: z.number().int().min(-9999).max(9999).optional(),
    mapDifference: z.number().int().min(-999).max(999).optional(),
    isEliminated: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { error: 'Provide at least one field to update.' });

// Login input with the email trimmed and lower-cased.
export const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email({ error: 'Enter a valid email address' })),
  password: z.string().min(1, 'Password is required').max(200),
});

// Which feed room a socket may join.
export const feedScopeSchema = z.union([
  z.object({ type: z.literal('live') }),
  z.object({ type: z.literal('tournament'), tournamentId: idSchema }),
]);

export type FeedScope = z.infer<typeof feedScopeSchema>;

export type TournamentCreateInput = z.infer<typeof tournamentCreateSchema>;
export type TournamentUpdateInput = z.infer<typeof tournamentUpdateSchema>;
export type TeamCreateInput = z.infer<typeof teamCreateSchema>;
export type TeamUpdateInput = z.infer<typeof teamUpdateSchema>;
export type MatchCreateInput = z.infer<typeof matchCreateSchema>;
export type MatchUpdateInput = z.infer<typeof matchUpdateSchema>;
export type StandingUpdateInput = z.infer<typeof standingUpdateSchema>;

// ---- battle royale ----
const optionalText = (max: number) => z.string().trim().max(max).transform((value) => (value === '' ? null : value)).nullable();
const memberSchema = z.strictObject({ id: idSchema.optional(), playerName: text(1, 40, 'Player name'), playerAvatarUrl: logoUrlSchema.nullable().optional(), role: optionalText(30).optional(), status: z.enum(['ACTIVE', 'ELIMINATED', 'DISQUALIFIED']).optional() });

export const participantSchema = z.strictObject({
  name: text(2, 60, 'Name'),
  tag: optionalText(6).optional(),
  logoUrl: logoUrlSchema.nullable().optional(),
  avatarUrl: logoUrlSchema.nullable().optional(),
  region: optionalText(40).optional(),
  socialLinks: socialLinksSchema.optional(),
  status: z.enum(['ACTIVE', 'ELIMINATED', 'DISQUALIFIED']).optional(),
  members: z.array(memberSchema).max(10).optional(),
});
export const participantBulkSchema = z.strictObject({ names: z.array(text(2, 60, 'Name')).min(1).max(50) });
export const participantImportSchema = z.strictObject({ csv: z.string().min(10, 'Paste or upload the CSV file').max(200_000, 'The file is too large') });
export const scoringRulesSchema = z.strictObject({
  rules: z.array(z.strictObject({ placement: z.number().int().min(1).max(50), placementPoints: z.number().int().min(0).max(1000), eliminationPoints: z.number().int().min(0).max(100), bonusPoints: z.number().int().min(-1000).max(1000) })).min(2).max(50),
});
export const battleMatchCreateSchema = z.strictObject({ tournamentId: idSchema, mapName: optionalText(40).optional(), scheduledAt: z.iso.datetime({ offset: true, error: 'Enter a valid date and time' }), streamUrl: streamUrlSchema.nullable().optional() });
// Standalone matches (created by the two-step wizard) can also change their game, name and mode label; the mode only while the draft has no teams.
export const standaloneMatchCreateSchema = z
  .strictObject({ gameName: text(2, 60, 'Game name'), mode: z.enum(BATTLE_MODES), modeLabel: optionalText(40).optional(), title: text(3, 80, 'Match name') })
  .refine((value) => value.mode !== 'CUSTOM' || Boolean(value.modeLabel), { error: 'Name your custom mode, for example Trio or Clash Squad.', path: ['modeLabel'] });
export const battleMatchUpdateSchema = z
  .strictObject({ mapName: optionalText(40).optional(), scheduledAt: z.iso.datetime({ offset: true, error: 'Enter a valid date and time' }).optional(), streamUrl: streamUrlSchema.nullable().optional(), title: text(3, 80, 'Match name').optional(), gameName: text(2, 60, 'Game name').optional(), mode: z.enum(BATTLE_MODES).optional(), modeLabel: optionalText(40).optional() })
  .refine((value) => Object.keys(value).length > 0, { error: 'Provide at least one field to update.' });
export const battleActionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('PUBLISH') }),
  z.strictObject({ type: z.literal('START') }),
  z.strictObject({ type: z.literal('PAUSE') }),
  z.strictObject({ type: z.literal('RESUME') }),
  z.strictObject({ type: z.literal('ADD_KILL'), entryId: idSchema, amount: z.number().int().min(1).max(20).optional() }),
  z.strictObject({ type: z.literal('REMOVE_KILL'), entryId: idSchema, amount: z.number().int().min(1).max(20).optional() }),
  z.strictObject({ type: z.literal('SET_KILLS'), entryId: idSchema, kills: z.number().int().min(0).max(999) }),
  z.strictObject({ type: z.literal('ELIMINATE'), entryId: idSchema }),
  z.strictObject({ type: z.literal('REVIVE'), entryId: idSchema }),
  z.strictObject({ type: z.literal('SET_PLACEMENT'), entryId: idSchema, placement: z.number().int().min(1).max(50).nullable() }),
  z.strictObject({ type: z.literal('ADD_BONUS'), entryId: idSchema, amount: z.number().int().min(-999).max(999) }),
  z.strictObject({ type: z.literal('SET_PENALTY'), entryId: idSchema, points: z.number().int().min(0).max(9999), reason: z.string().trim().max(200).nullable().default(null) }),
  z.strictObject({ type: z.literal('DISQUALIFY'), entryId: idSchema }),
  z.strictObject({ type: z.literal('REINSTATE'), entryId: idSchema }),
  z.strictObject({ type: z.literal('FINISH') }),
  z.strictObject({ type: z.literal('CANCEL') }),
  z.strictObject({ type: z.literal('UNDO') }),
]);
export const memberStatsSchema = z
  .strictObject({ kills: z.number().int().min(0).max(999).optional(), damage: z.number().int().min(0).max(100000).optional(), survivalSeconds: z.number().int().min(0).max(7200).optional(), status: z.enum(['ACTIVE', 'ELIMINATED', 'DISQUALIFIED']).optional() })
  .refine((value) => Object.keys(value).length > 0, { error: 'Provide at least one field to update.' });
export const contactSchema = z.strictObject({ name: text(2, 80, 'Name'), email: z.string().trim().toLowerCase().max(254).pipe(z.email({ error: 'Enter a valid email address' })), subject: text(3, 120, 'Subject'), message: text(10, 3000, 'Message'), website: z.string().max(0).optional() });
export const newsletterSchema = z.strictObject({ email: z.string().trim().toLowerCase().max(254).pipe(z.email({ error: 'Enter a valid email address' })), website: z.string().max(0).optional() });
export const sponsorSchema = z.strictObject({ name: text(2, 60, 'Name'), logoUrl: logoUrlSchema.nullable().optional(), websiteUrl: z.url({ protocol: /^https?$/ }).max(300).nullable().optional(), sortOrder: z.number().int().min(0).max(999).optional() });

export type ParticipantInput = z.infer<typeof participantSchema>;
export type BattleActionInput = z.infer<typeof battleActionSchema>;
export type StandaloneMatchCreateInput = z.infer<typeof standaloneMatchCreateSchema>;
export type BattleMatchCreateInput = z.infer<typeof battleMatchCreateSchema>;
export type BattleMatchUpdateInput = z.infer<typeof battleMatchUpdateSchema>;
export type ScoringRulesInput = z.infer<typeof scoringRulesSchema>;

// ---- Monthly / Weekly Mania pages and Top Scores ----
export const MANIA_TYPES = ['Monthly Mania', 'Weekly Mania'] as const;
export const maniaSchema = z
  .strictObject({ name: text(2, 80, 'Name'), type: text(2, 40, 'Type'), description: optionalText(600).optional(), startDate: dateOnly.nullable().optional(), endDate: dateOnly.nullable().optional() })
  .refine((value) => !value.startDate || !value.endDate || value.endDate >= value.startDate, endAfterStart);
export const qualifiedTeamSchema = z.strictObject({ teamName: text(2, 60, 'Team name'), logoUrl: logoUrlSchema.nullable().optional() });
export const topPerformerSchema = z.strictObject({
  playerName: text(2, 40, 'Player name'),
  teamName: text(2, 60, 'Team name'),
  photoUrl: logoUrlSchema.nullable().optional(),
  kills: z.number().int().min(0).max(9999),
  points: z.number().int().min(0).max(99999),
  isMvp: z.boolean().default(false),
  notes: optionalText(300).optional(),
  isVisible: z.boolean().default(true),
});
export const topPerformerVisibilitySchema = z.strictObject({ isVisible: z.boolean() });
export const reorderSchema = z.strictObject({ ids: z.array(idSchema).min(1).max(200) });
export type ManiaInput = z.infer<typeof maniaSchema>;
export type QualifiedTeamInput = z.infer<typeof qualifiedTeamSchema>;
export type TopPerformerInput = z.infer<typeof topPerformerSchema>;
