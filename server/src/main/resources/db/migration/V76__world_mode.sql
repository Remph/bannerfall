-- 2.2 G1: world modes and Blitz (docs/plan/13-game-modes.md §8, 02-game-rules §33).
-- mode: STANDARD (every world so far) or BLITZ, a weekend round that stands still at night.
-- rest_start_hour, rest_end_hour: the hours a BLITZ rests, German time; equal = no nights.
-- start_level: VILLAGE (every world so far) or TOWN, new villages start built up.
-- nights_from: a BLITZ never falls asleep or wakes at a moment before this one (when it opened, last
-- woke, was reopened or got other hours), so a night already played is not slept afterwards.
-- storage_full_push.emptied: in a BLITZ the owner has spent since the push, so the next full
-- warehouse is pushed again, once the last push is an hour old.

alter table world_settings
    add column mode            varchar(16) not null default 'STANDARD'
        check (mode in ('STANDARD', 'BLITZ')),
    add column rest_start_hour integer     not null default 23
        check (rest_start_hour between 0 and 23),
    add column rest_end_hour   integer     not null default 8
        check (rest_end_hour between 0 and 23),
    add column start_level     varchar(16) not null default 'VILLAGE'
        check (start_level in ('VILLAGE', 'TOWN')),
    add column nights_from     timestamptz,
    add constraint world_settings_blitz_not_solo check (mode <> 'BLITZ' or not solo_mode);

alter table storage_full_push
    add column emptied boolean not null default false;
