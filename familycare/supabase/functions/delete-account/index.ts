// delete-account — secure, retryable account deletion.
// The caller's JWT is verified before any service-role operation begins.
// Storage purge must succeed before family rows or the auth user are deleted.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function preflight(): Response {
  return new Response("ok", { status: 204, headers: corsHeaders });
}

async function purgePrefix(admin: SupabaseClient, bucket: string, prefix: string): Promise<void> {
  for (let pass = 0; pass < 1000; pass++) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 100 });
    if (error) throw error;
    if (!data || data.length === 0) return;

    const files: string[] = [];
    for (const entry of data) {
      if (entry.id === null) {
        await purgePrefix(admin, bucket, `${prefix}/${entry.name}`);
      } else {
        files.push(`${prefix}/${entry.name}`);
      }
    }

    if (files.length > 0) {
      const { error: removeError } = await admin.storage.from(bucket).remove(files);
      if (removeError) throw removeError;
    }
  }
  throw new Error(`could_not_empty_storage_prefix:${bucket}/${prefix}`);
}

// Profile deletion cascades through the user's authored posts. Their family-media objects must be removed first, including objects
// in shared families that are not being deleted with the account.
async function collectOwnedFamilyMediaPaths(
  admin: SupabaseClient,
  userId: string,
): Promise<string[]> {
  const paths = new Set<string>();

  const addPath = (path: string | null, familyId: string, source: string) => {
    if (!path) return;
    // Never let a corrupted row make this service-role function delete an
    // object from a different family's folder.
    if (path.split("/")[0] !== familyId) {
      throw new Error(`invalid_family_media_path:${source}:${familyId}`);
    }
    paths.add(path);
  };

  const { data: posts, error: postsError } = await admin
    .from("family_posts")
    .select("id")
    .eq("author_id", userId);
  if (postsError) throw postsError;

  const postIds = (posts ?? []).map((post: { id: string }) => post.id);
  if (postIds.length > 0) {
    const { data: media, error: mediaError } = await admin
      .from("post_media")
      .select("family_id, storage_path")
      .in("post_id", postIds);
    if (mediaError) throw mediaError;
    for (const row of media ?? []) {
      addPath(row.storage_path, row.family_id, "post_media");
    }
  }

  return [...paths];
}

async function removeObjectPaths(
  admin: SupabaseClient,
  bucket: string,
  paths: string[],
): Promise<void> {
  for (let offset = 0; offset < paths.length; offset += 100) {
    const { error } = await admin.storage.from(bucket).remove(paths.slice(offset, offset + 100));
    if (error) throw error;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "missing_authorization" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("delete-account is missing required Supabase secrets");
    return json({ error: "deletion_unavailable" }, 503);
  }

  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const {
    data: { user },
    error: userError,
  } = await caller.auth.getUser();
  if (userError || !user) return json({ error: "unauthorized" }, 401);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Phase 1: validate ownership and obtain family storage prefixes. No rows
  // are deleted here, so a failed Storage purge can be retried safely.
  const { data: familyIds, error: prepareError } = await admin.rpc(
    "prepare_account_deletion",
    { p_user: user.id },
  );
  if (prepareError) {
    if (prepareError.message?.includes("ownership_transfer_required")) {
      return json({ error: "ownership_transfer_required" }, 409);
    }
    console.error("prepare_account_deletion failed", prepareError);
    return json({ error: "deletion_failed" }, 500);
  }

  // Phase 2: purge private objects before deleting any owning database rows.
  // Remove individually owned media in shared families, then remove complete
  // prefixes for eligible empty families owned by the departing account.
  try {
    await purgePrefix(admin, "avatars", user.id);
    const ownedMediaPaths = await collectOwnedFamilyMediaPaths(admin, user.id);
    await removeObjectPaths(admin, "family-media", ownedMediaPaths);
    for (const familyId of (familyIds ?? []) as string[]) {
      await purgePrefix(admin, "family-media", familyId);
    }
  } catch (storageError) {
    console.error("account storage purge failed; deletion paused for retry", storageError);
    return json({ error: "storage_cleanup_incomplete_retry_required" }, 503);
  }

  // Phase 3: re-check membership under row locks before deleting empty families.
  const { error: finalizeError } = await admin.rpc(
    "finalize_account_deletion",
    { p_user: user.id },
  );
  if (finalizeError) {
    if (finalizeError.message?.includes("ownership_transfer_required")) {
      return json({ error: "ownership_transfer_required" }, 409);
    }
    console.error("finalize_account_deletion failed", finalizeError);
    return json({ error: "deletion_failed" }, 500);
  }

  // Phase 4: delete the auth user last. If this fails, retrying is safe:
  // the Storage prefixes are empty and finalization is idempotent.
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error("auth user deletion failed", deleteError);
    return json({ error: "deletion_failed" }, 500);
  }

  return json({ ok: true });
});
