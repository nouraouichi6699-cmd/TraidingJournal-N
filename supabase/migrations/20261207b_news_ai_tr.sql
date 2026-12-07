-- The AI's translation of each headline (English <-> Arabic).
alter table public.news_ai add column if not exists tr text;
