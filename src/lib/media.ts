// The site's big files (videos) live in Supabase Storage, in the public "media" bucket, not in the GitHub repo.
// See supabase/migrations/20261226_media_bucket.sql. VITE_MEDIA_BASE can point elsewhere (a CDN) without code changes.
import { SUPABASE_URL } from "./supabase";

const BASE: string = (import.meta.env?.VITE_MEDIA_BASE as string | undefined) ?? `${SUPABASE_URL}/storage/v1/object/public/media`;

/** The public address of a file in the media bucket. */
export const media = (name: string) => `${BASE.replace(/\/$/, "")}/${name}`;
