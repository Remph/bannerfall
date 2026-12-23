-- Seed codes (docs/plan/13-game-modes.md §9, 02-game-rules §34).
-- world_seed: the 40 random bits a new world's map and lords are rolled from. Null for a world that
-- was created before: its map came from free dice, so no code can bring it back.
-- created_code: the code of the world as it was created. Some settings that shape the map can change
-- while the world runs; the code a running world shows takes those from here.
-- players_placed: how many players got their first village, so the next one has its own dice.

alter table world_settings
    add column world_seed     bigint
        check (world_seed between 0 and 1099511627775),
    add column created_code   text,
    add column players_placed integer not null default 0;
