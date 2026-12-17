// Care module (§6): daily check-ins and care requests.
// RLS enforces visibility: check-ins need viewCheckins, requests need
// viewRequests (or own rows). A missed check-in is a prompt, never proof
// of an emergency.
import { supabase } from "@/services/supabase/client";
import type { CareRequestType } from "@/features/council/schemas";
import { utcDayStartIso, utcToday } from "@/shared/utils/time";

export type CheckinSummary = {
  userId: string;
  fullName: string;
  checkedInAt: string;
  note: string;
};

export type CareRequest = {
  id: string;
  requestType: CareRequestType;
  details: string;
  status: "open" | "claimed" | "resolved" | "cancelled";
  createdAt: string;
  resolvedAt: string | null;
  isMine: boolean;
  claimerName: string | null;
};

export type TodayCheckin = { checkedInAt: string; note: string } | null;

export async function fetchTodayCheckin(
  familyId: string,
  userId: string,
): Promise<TodayCheckin> {
  const { data, error } = await supabase
    .from("daily_checkins")
    .select("checked_in_at, note")
    .eq("family_id", familyId)
    .eq("user_id", userId)
    .eq("checkin_date", utcToday())
    .maybeSingle();
  if (error) throw error;
  return data ? { checkedInAt: data.checked_in_at, note: data.note ?? "" } : null;
}

export async function fetchFamilyCheckinsToday(
  familyId: string,
): Promise<CheckinSummary[]> {
  const { data, error } = await supabase
    .from("daily_checkins")
    .select(
      "user_id, checked_in_at, note, user:profiles!daily_checkins_user_id_fkey(full_name)",
    )
    .eq("family_id", familyId)
    .gte("checked_in_at", utcDayStartIso())
    .order("checked_in_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as {
    user_id: string;
    checked_in_at: string;
    note: string | null;
    user: { full_name: string } | null;
  }[]).map((row) => ({
    userId: row.user_id,
    fullName: row.user?.full_name ?? "",
    checkedInAt: row.checked_in_at,
    note: row.note ?? "",
  }));
}

// Returns "already" when today's check-in exists (unique index per UTC day).
export async function submitCheckin(input: {
  familyId: string;
  userId: string;
  note?: string;
}): Promise<"ok" | "already"> {
  const { error } = await supabase.from("daily_checkins").insert({
    family_id: input.familyId,
    user_id: input.userId,
    source: "app",
    note: input.note ?? "",
  });
  if (!error) return "ok";
  if (error.code === "23505" || /once_per_day|unique|duplicate/i.test(error.message)) {
    return "already";
  }
  throw error;
}

type RawRequestRow = {
  id: string;
  request_type: string;
  details: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
  requested_by: string;
  claimer: { full_name: string } | null;
};

export async function fetchOpenRequests(
  familyId: string,
  userId: string,
): Promise<CareRequest[]> {
  const { data, error } = await supabase
    .from("care_requests")
    .select(
      "id, request_type, details, status, created_at, resolved_at, requested_by, " +
        "claimer:profiles!care_requests_claimed_by_fkey(full_name)",
    )
    .eq("family_id", familyId)
    .in("status", ["open", "claimed"])
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as RawRequestRow[]).map((row) => ({
    id: row.id,
    requestType: row.request_type as CareRequestType,
    details: row.details,
    status: row.status as CareRequest["status"],
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
    isMine: row.requested_by === userId,
    claimerName: row.claimer?.full_name ?? null,
  }));
}

export async function createCareRequest(input: {
  familyId: string;
  userId: string;
  requestType: CareRequestType;
  details?: string;
}): Promise<void> {
  const { error } = await supabase.from("care_requests").insert({
    family_id: input.familyId,
    requested_by: input.userId,
    request_type: input.requestType,
    details: input.details ?? "",
  });
  if (error) throw error;
}

export async function updateCareRequest(
  requestId: string,
  action: "claim" | "resolve" | "cancel" | "reopen",
  userId: string,
): Promise<void> {
  const patch =
    action === "claim"
      ? { status: "claimed" as const, claimed_by: userId }
      : action === "resolve"
        // PostgreSQL assigns resolved_at from its own clock in the update guard.
        ? { status: "resolved" as const }
        : action === "cancel"
          ? { status: "cancelled" as const }
          : { status: "open" as const, claimed_by: null, resolved_at: null };

  const { data, error } = await supabase
    .from("care_requests")
    .update(patch)
    .eq("id", requestId)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  // PostgREST returns no row when RLS filters the update or the request no
  // longer exists. Do not report a successful action for a silent no-op.
  if (!data) throw new Error("not_allowed");
}
