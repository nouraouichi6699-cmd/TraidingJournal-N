-- Public "media" bucket for the site's big videos (the Leaderboard trailer and arena loop), so they are not kept in
-- the GitHub repo. Run once in the Supabase SQL editor. Safe to run again.
-- Then upload the files in Storage > media (drag and drop): mizan-trailer.mp4, arena-loop.mp4.
-- Reads are public (anyone with the link, like any file of a website); only the dashboard (or the service key) uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 52428800, array['video/mp4', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
