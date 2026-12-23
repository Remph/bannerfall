-- The colour of a village tag: one of six, chosen by the tag's owner and read by nobody else. The
-- rows of a player with the same tag always carry the same colour. The tags in use get the colours in
-- alphabetical order, so a player's first six tags differ from the start.

alter table village_tag add column color varchar(10);

update village_tag t
   set color = (array['ORANGE', 'PURPLE', 'BLUE', 'PINK', 'CYAN', 'GREY'])[1 + (r.place - 1) % 6]
  from (select village_id, dense_rank() over (partition by player_id order by tag) as place
          from village_tag) r
 where r.village_id = t.village_id;

alter table village_tag
    alter column color set not null,
    add constraint village_tag_color_check
        check (color in ('ORANGE', 'PURPLE', 'BLUE', 'PINK', 'CYAN', 'GREY'));
