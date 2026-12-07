-- Headline translations in three languages ({ "ar": ..., "en": ..., "fr": ... }); replaces the single "tr".
alter table public.news_ai add column if not exists trs jsonb;
