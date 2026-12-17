import { supabase } from "@/services/supabase/client";

export type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  deep_link: string | null;
  read_at: string | null;
  sent_at: string;
};

export async function fetchNotifications(userId: string): Promise<NotificationRow[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select("id, type, title, body, data, deep_link, read_at, sent_at")
    .eq("recipient_id", userId)
    .order("sent_at", { ascending: false })
    .limit(75);

  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    data: row.data && typeof row.data === "object" && !Array.isArray(row.data)
      ? row.data as Record<string, unknown>
      : {},
  }));
}

export async function markNotificationRead(userId: string, id: string): Promise<void> {
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("recipient_id", userId)
    .is("read_at", null)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  // PostgREST can return no error when RLS filters the update to zero rows.
  // Report that outcome instead of presenting an unauthorized/missing row
  // as successfully marked read.
  if (!data) throw new Error("not_allowed");
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", userId)
    .is("read_at", null);
  if (error) throw error;
}
