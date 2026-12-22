-- Admin sign-in lockout counters.
ALTER TABLE "users" ADD COLUMN "failed_logins" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "locked_until" TIMESTAMP(3);

-- Standalone matches created by the two-step wizard live in a hidden container tournament.
ALTER TABLE "tournaments" ADD COLUMN "standalone" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "battle_matches" ADD COLUMN "title" TEXT, ADD COLUMN "mode_label" TEXT;

-- Penalties: points deducted for unfair play, with an organiser-only reason.
ALTER TABLE "battle_entries" ADD COLUMN "penalty_points" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "penalty_reason" TEXT;
ALTER TABLE "battle_entries" DROP CONSTRAINT "battle_entries_values_chk";
ALTER TABLE "battle_entries" ADD CONSTRAINT "battle_entries_values_chk" CHECK ("kills" BETWEEN 0 AND 999 AND "manual_bonus" BETWEEN -9999 AND 9999 AND "penalty_points" BETWEEN 0 AND 9999 AND ("placement_override" IS NULL OR "placement_override" BETWEEN 1 AND 50) AND ("final_placement" IS NULL OR "final_placement" BETWEEN 1 AND 50));

-- Monthly / Weekly Mania pages with their qualified teams.
CREATE TABLE "mania_tournaments" ("id" TEXT NOT NULL, "name" TEXT NOT NULL, "type" TEXT NOT NULL, "description" TEXT, "start_date" DATE, "end_date" DATE, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "mania_tournaments_pkey" PRIMARY KEY ("id"));
CREATE TABLE "qualified_teams" ("id" TEXT NOT NULL, "mania_id" TEXT NOT NULL, "team_name" TEXT NOT NULL, "logo_url" TEXT, "sort_order" INTEGER NOT NULL DEFAULT 0, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "qualified_teams_pkey" PRIMARY KEY ("id"));

-- Players featured on the public Top Scores page.
CREATE TABLE "top_performers" ("id" TEXT NOT NULL, "player_name" TEXT NOT NULL, "team_name" TEXT NOT NULL, "photo_url" TEXT, "kills" INTEGER NOT NULL DEFAULT 0, "points" INTEGER NOT NULL DEFAULT 0, "is_mvp" BOOLEAN NOT NULL DEFAULT false, "notes" TEXT, "display_order" INTEGER NOT NULL DEFAULT 0, "is_visible" BOOLEAN NOT NULL DEFAULT true, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "top_performers_pkey" PRIMARY KEY ("id"));

-- Indexes for the public feeds, score lookups and tournament lists.
CREATE INDEX "tournaments_standalone_status_idx" ON "tournaments"("standalone", "status");
CREATE INDEX "tournaments_status_start_date_idx" ON "tournaments"("status", "start_date");
CREATE INDEX "battle_matches_tournament_id_status_idx" ON "battle_matches"("tournament_id", "status");
CREATE INDEX "battle_entries_participant_id_idx" ON "battle_entries"("participant_id");
CREATE INDEX "mania_tournaments_created_at_idx" ON "mania_tournaments"("created_at");
CREATE UNIQUE INDEX "qualified_teams_mania_id_team_name_key" ON "qualified_teams"("mania_id", "team_name");
CREATE INDEX "qualified_teams_mania_id_sort_order_idx" ON "qualified_teams"("mania_id", "sort_order");
CREATE INDEX "top_performers_is_visible_display_order_idx" ON "top_performers"("is_visible", "display_order");

ALTER TABLE "qualified_teams" ADD CONSTRAINT "qualified_teams_mania_id_fkey" FOREIGN KEY ("mania_id") REFERENCES "mania_tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "top_performers" ADD CONSTRAINT "top_performers_values_chk" CHECK ("kills" BETWEEN 0 AND 9999 AND "points" BETWEEN 0 AND 99999);
