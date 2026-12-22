-- New enum values live in their own migration: PostgreSQL cannot use a value in the transaction that adds it.
ALTER TYPE "MatchStatus" ADD VALUE IF NOT EXISTS 'DRAFT';
ALTER TYPE "TournamentMode" ADD VALUE IF NOT EXISTS 'CUSTOM';
ALTER TYPE "ParticipantType" ADD VALUE IF NOT EXISTS 'CUSTOM';
ALTER TYPE "BattleAction" ADD VALUE IF NOT EXISTS 'PUBLISH';
ALTER TYPE "BattleAction" ADD VALUE IF NOT EXISTS 'SET_PENALTY';
