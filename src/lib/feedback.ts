// The feedback wall (table public.feedback, migration 20261202_feedback_wall.sql): every signed-in user reads all
// notes, posts their own (200 characters, one a minute), deletes their own; admins delete any and set its status.
import { supabase } from "./supabase";

export type FeedbackStatus = "new" | "planned" | "fixed";
export interface FeedbackNote { id: string; user_id: string; author: string; body: string; status: FeedbackStatus; created_at: string }
export const FEEDBACK_MAX = 200;
export type FeedbackError = "rateLimited" | "notReady" | "failed";

const why = (e: { message?: string; code?: string } | null): FeedbackError =>
  !e ? "failed" : /feedback_rate_limited/.test(e.message ?? "") ? "rateLimited" : e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/.test(e.message ?? "") ? "notReady" : "failed";

export async function listFeedback(limit = 100): Promise<{ notes: FeedbackNote[]; error?: FeedbackError }> {
  const { data, error } = await supabase.from("feedback").select("id,user_id,author,body,status,created_at").order("created_at", { ascending: false }).limit(limit);
  return error ? { notes: [], error: why(error) } : { notes: (data ?? []) as FeedbackNote[] };
}

export async function postFeedback(author: string, body: string): Promise<{ note?: FeedbackNote; error?: FeedbackError }> {
  const text = body.trim().slice(0, FEEDBACK_MAX), name = (author.trim() || "Trader").slice(0, 40);
  if (!text) return { error: "failed" };
  const { data, error } = await supabase.from("feedback").insert({ author: name, body: text }).select("id,user_id,author,body,status,created_at").single();
  return error ? { error: why(error) } : { note: data as FeedbackNote };
}

export async function deleteFeedback(id: string): Promise<boolean> {
  const { error } = await supabase.from("feedback").delete().eq("id", id);
  return !error;
}

export async function setFeedbackStatus(id: string, status: FeedbackStatus): Promise<boolean> {
  const { error } = await supabase.from("feedback").update({ status }).eq("id", id);
  return !error;
}

export async function amIFeedbackAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_app_admin");
  return !error && data === true;
}
