-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ORGANISER');

-- CreateEnum
CREATE TYPE "TournamentStatus" AS ENUM ('UPCOMING', 'ONGOING', 'COMPLETED');

-- CreateEnum
CREATE TYPE "TournamentFormat" AS ENUM ('SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'ROUND_ROBIN', 'GROUP_STAGE', 'SWISS');

-- CreateEnum
CREATE TYPE "TeamStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "MatchFormat" AS ENUM ('BO1', 'BO3', 'BO5', 'CUSTOM');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('UPCOMING', 'LIVE', 'PAUSED', 'FINISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MapStatus" AS ENUM ('PENDING', 'LIVE', 'FINISHED');

-- CreateEnum
CREATE TYPE "StandingStatus" AS ENUM ('ACTIVE', 'ELIMINATED', 'CHAMPION');

-- CreateEnum
CREATE TYPE "ScoreAction" AS ENUM ('START_MATCH', 'PAUSE_MATCH', 'RESUME_MATCH', 'SCORE_INCREMENT', 'SCORE_DECREMENT', 'SCORE_SET', 'SELECT_MAP', 'END_MAP', 'FINISH_MATCH', 'CANCEL_MATCH', 'UNDO');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'ORGANISER',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournaments" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "format" "TournamentFormat" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "prize_pool" TEXT,
    "status" "TournamentStatus" NOT NULL DEFAULT 'UPCOMING',
    "rules" TEXT,
    "logo_url" TEXT,
    "points_per_win" INTEGER NOT NULL DEFAULT 3,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tournaments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "logo_url" TEXT,
    "region" TEXT NOT NULL,
    "social_links" JSONB NOT NULL DEFAULT '{}',
    "status" "TeamStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_teams" (
    "tournament_id" TEXT NOT NULL,
    "team_id" TEXT NOT NULL,

    CONSTRAINT "tournament_teams_pkey" PRIMARY KEY ("tournament_id","team_id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" TEXT NOT NULL,
    "tournament_id" TEXT NOT NULL,
    "team_a_id" TEXT NOT NULL,
    "team_b_id" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'Group Stage',
    "format" "MatchFormat" NOT NULL DEFAULT 'BO3',
    "best_of" INTEGER NOT NULL DEFAULT 3,
    "status" "MatchStatus" NOT NULL DEFAULT 'UPCOMING',
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "stream_url" TEXT,
    "winner_team_id" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_maps" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "map_number" INTEGER NOT NULL,
    "map_name" TEXT,
    "status" "MapStatus" NOT NULL DEFAULT 'PENDING',
    "team_a_score" INTEGER NOT NULL DEFAULT 0,
    "team_b_score" INTEGER NOT NULL DEFAULT 0,
    "winner_team_id" TEXT,

    CONSTRAINT "match_maps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "score_events" (
    "id" SERIAL NOT NULL,
    "match_id" TEXT NOT NULL,
    "map_id" TEXT,
    "team_id" TEXT,
    "action" "ScoreAction" NOT NULL,
    "old_score" INTEGER,
    "new_score" INTEGER,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undone_at" TIMESTAMP(3),
    "metadata" JSONB,

    CONSTRAINT "score_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "standings" (
    "tournament_id" TEXT NOT NULL,
    "team_id" TEXT NOT NULL,
    "matches_played" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "points" INTEGER NOT NULL DEFAULT 0,
    "map_difference" INTEGER NOT NULL DEFAULT 0,
    "status" "StandingStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_eliminated" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "standings_pkey" PRIMARY KEY ("tournament_id","team_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "tournaments_slug_key" ON "tournaments"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "teams_name_key" ON "teams"("name");

-- CreateIndex
CREATE INDEX "tournament_teams_team_id_idx" ON "tournament_teams"("team_id");

-- CreateIndex
CREATE INDEX "matches_tournament_id_scheduled_at_idx" ON "matches"("tournament_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "matches_status_scheduled_at_idx" ON "matches"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "matches_team_a_id_idx" ON "matches"("team_a_id");

-- CreateIndex
CREATE INDEX "matches_team_b_id_idx" ON "matches"("team_b_id");

-- CreateIndex
CREATE UNIQUE INDEX "match_maps_match_id_map_number_key" ON "match_maps"("match_id", "map_number");

-- CreateIndex
CREATE INDEX "score_events_match_id_id_idx" ON "score_events"("match_id", "id");

-- AddForeignKey
ALTER TABLE "tournament_teams" ADD CONSTRAINT "tournament_teams_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_teams" ADD CONSTRAINT "tournament_teams_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_team_a_id_fkey" FOREIGN KEY ("team_a_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_team_b_id_fkey" FOREIGN KEY ("team_b_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_winner_team_id_fkey" FOREIGN KEY ("winner_team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_maps" ADD CONSTRAINT "match_maps_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_maps" ADD CONSTRAINT "match_maps_winner_team_id_fkey" FOREIGN KEY ("winner_team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_map_id_fkey" FOREIGN KEY ("map_id") REFERENCES "match_maps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "standings" ADD CONSTRAINT "standings_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "standings" ADD CONSTRAINT "standings_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Integrity checks (database-level safety net; not modelled by Prisma)
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_dates_chk" CHECK ("end_date" >= "start_date");
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_points_per_win_chk" CHECK ("points_per_win" BETWEEN 0 AND 100);
ALTER TABLE "matches" ADD CONSTRAINT "matches_distinct_teams_chk" CHECK ("team_a_id" <> "team_b_id");
ALTER TABLE "matches" ADD CONSTRAINT "matches_best_of_chk" CHECK ("best_of" BETWEEN 1 AND 15 AND "best_of" % 2 = 1);
ALTER TABLE "match_maps" ADD CONSTRAINT "match_maps_scores_chk" CHECK ("team_a_score" BETWEEN 0 AND 999 AND "team_b_score" BETWEEN 0 AND 999);
ALTER TABLE "standings" ADD CONSTRAINT "standings_counts_chk" CHECK ("matches_played" >= 0 AND "wins" >= 0 AND "losses" >= 0);
ALTER TABLE "standings" ADD CONSTRAINT "standings_elimination_chk" CHECK (("status" = 'ELIMINATED') = "is_eliminated");
