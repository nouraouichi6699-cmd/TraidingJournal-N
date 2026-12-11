-- GLORIA_RPG: add the Joker, the wildcard. She is reached when a month meets the gates of three or more of the six
-- positive characters at once (and not the Elf's, which is checked first); the real rule lives in
-- src/services/gloriaCharacterRules.ts (CHARACTER_PATHS.joker). The threshold columns are display references only.
-- Not applied automatically: run it in the Supabase SQL editor, after 20261114_gloria_characters_reseed.sql.

insert into public.gloria_characters (id, name, name_ar, level, min_win_rate, max_drawdown, min_rr, required_behavior, description, description_ar, icon, stat_focus) values
  ('joker', 'Joker', 'الجوكر', 'positive', 60, 8, 0.5, 'Meets 3 or more positive characters at once -- the wildcard just below the Elf',
   'The wildcard: good enough to be three heroes at once.', 'الورقة الرابحة: قوية بما يكفي لتكون ثلاثة أبطال معاً.', 'Spade', 'intelligence')
on conflict (id) do update set
  name = excluded.name, name_ar = excluded.name_ar, level = excluded.level,
  min_win_rate = excluded.min_win_rate, max_drawdown = excluded.max_drawdown, min_rr = excluded.min_rr,
  required_behavior = excluded.required_behavior, description = excluded.description, description_ar = excluded.description_ar,
  icon = excluded.icon, stat_focus = excluded.stat_focus;
