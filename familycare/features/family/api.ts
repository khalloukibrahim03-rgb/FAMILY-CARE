// All family-related Supabase calls live here; screens never touch the
// client directly. Authorization is enforced server-side (RPCs + RLS).
import { supabase } from "@/services/supabase/client";
import type { Json } from "@/services/supabase/database.types";
import { normalizeMemberPermissions, notificationPrefsSchema, type MemberPermissions, type NotificationPrefs } from "./schemas";

export type FamilyRole = "owner" | "admin" | "parent" | "member";

export type FamilySummary = {
  id: string;
  name: string;
  timezone: string;
  checkin_expected_at: string;
  checkin_grace_minutes: number;
};

export type MyFamily = {
  role: FamilyRole;
  userId: string;
  displayName: string;
  permissions: MemberPermissions;
  family: FamilySummary;
};

export type FamilyMemberRow = {
  user_id: string;
  role: FamilyRole;
  display_name: string;
  permissions: MemberPermissions;
  joined_at: string;
  profile: { email: string; full_name: string; avatar_path: string | null } | null;
};

export type InvitationRow = {
  id: string;
  email: string;
  role: "admin" | "parent" | "member";
  status: "pending" | "accepted" | "revoked";
  expires_at: string;
  created_at: string;
};

export async function fetchMyFamilies(userId: string): Promise<MyFamily[]> {
  // RLS lets a member read EVERY member row of their families, so the query
  // must be scoped to the signed-in user. Without this filter a regular member
  // received the owner's row (earliest joined_at) as "their" membership.
  const { data, error } = await supabase
    .from("family_members")
    .select(
      "user_id, role, display_name, permissions, joined_at, family:families(id, name, timezone, checkin_expected_at, checkin_grace_minutes)",
    )
    .eq("user_id", userId)
    .order("joined_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).flatMap((row) => {
    if (!row.family) return [];
    return [{
      role: row.role,
      userId: row.user_id,
      displayName: row.display_name,
      permissions: normalizeMemberPermissions(row.permissions),
      family: row.family,
    }];
  });
}

export async function createFamily(input: {
  name: string;
  timezone: string;
}): Promise<string> {
  const { data, error } = await supabase.rpc("create_family", {
    p_name: input.name,
    p_timezone: input.timezone,
  });
  if (error) throw error;
  return data;
}

export async function createInvitation(input: {
  familyId: string;
  email: string;
  role: "admin" | "parent" | "member";
}): Promise<string> {
  const { data, error } = await supabase.rpc("create_invitation", {
    p_family_id: input.familyId,
    p_email: input.email,
    p_role: input.role,
  });
  if (error) throw error;
  return data;
}

export async function acceptInvitation(token: string): Promise<string> {
  const { data, error } = await supabase.rpc("accept_invitation", {
    p_token: token,
  });
  if (error) throw error;
  return data;
}

export async function revokeInvitation(invitationId: string): Promise<void> {
  const { error } = await supabase.rpc("revoke_invitation", {
    p_invitation_id: invitationId,
  });
  if (error) throw error;
}

export async function fetchMembers(familyId: string): Promise<FamilyMemberRow[]> {
  const { data, error } = await supabase
    .from("family_members")
    .select(
      "user_id, role, display_name, permissions, joined_at, profile:profiles!family_members_user_id_fkey(email, full_name, avatar_path)",
    )
    .eq("family_id", familyId)
    .order("joined_at");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    permissions: normalizeMemberPermissions(row.permissions),
  }));
}

export async function fetchInvitations(familyId: string): Promise<InvitationRow[]> {
  const { data, error } = await supabase
    .from("family_invitations")
    .select("id, email, role, status, expires_at, created_at")
    .eq("family_id", familyId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => {
    if (row.role === "owner") {
      throw new Error("Invalid owner role on a family invitation");
    }
    if (row.status !== "pending" && row.status !== "accepted" && row.status !== "revoked") {
      throw new Error("Invalid status on a family invitation");
    }
    return {
      ...row,
      role: row.role as InvitationRow["role"],
      status: row.status as InvitationRow["status"],
    };
  });
}

export async function updateMemberPermissions(input: {
  familyId: string;
  userId: string;
  permissions: MemberPermissions;
}): Promise<void> {
  const { data, error } = await supabase
    .from("family_members")
    .update({ permissions: input.permissions })
    .eq("family_id", input.familyId)
    .eq("user_id", input.userId)
    .select("user_id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("not_allowed");
}

export async function fetchNotificationPrefs(input: {
  familyId: string;
  userId: string;
}): Promise<NotificationPrefs> {
  const { data, error } = await supabase
    .from("notification_preferences")
    .select("prefs")
    .eq("family_id", input.familyId)
    .eq("user_id", input.userId)
    .maybeSingle();
  if (error) throw error;
  const parsed = notificationPrefsSchema.safeParse(data?.prefs);
  return parsed.success ? parsed.data : {
    push: true,
    email: false,
    quietHoursStart: "22:00",
    quietHoursEnd: "08:00",
  };
}

export async function upsertNotificationPrefs(input: {
  familyId: string;
  userId: string;
  prefs: NotificationPrefs;
}): Promise<void> {
  const { error } = await supabase.from("notification_preferences").upsert({
    user_id: input.userId,
    family_id: input.familyId,
    prefs: input.prefs as unknown as NonNullable<Json>,
  });
  if (error) throw error;
}

export function invitationLink(token: string): string {
  return `familycare://invite?token=${token}`;
}

// Map server-side RPC errors to i18n keys (never leak raw messages).
export function mapFamilyError(error: unknown): string {
  const message = (error as { message?: string } | null)?.message ?? "";
  if (/already belong to a family/i.test(message)) return "family.error.alreadyMember";
  if (/invitation not found/i.test(message)) return "family.error.inviteNotFound";
  if (/invitation expired/i.test(message)) return "family.error.inviteExpired";
  if (/another email address/i.test(message)) return "family.error.inviteEmailMismatch";
  if (/family admin required/i.test(message)) return "family.error.adminRequired";
  return "common.error";
}
