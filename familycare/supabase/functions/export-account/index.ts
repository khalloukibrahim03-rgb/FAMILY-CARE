// export-account — return only records visible to the authenticated caller.
// All reads use the caller JWT (never service_role), so database grants and RLS
// remain the authorization boundary for every exported family record.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, private",
      "Pragma": "no-cache",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "method_not_allowed" }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return response({ error: "missing_authorization" }, 401);

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (!url || !anonKey) return response({ error: "export_unavailable" }, 503);

  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // PostgREST commonly caps a response at 1,000 rows. Export in stable,
  // ordered pages so larger family workspaces are not silently truncated.
  // A hard ceiling fails explicitly rather than returning an incomplete file.
  const exportPageSize = 500;
  const exportMaxRowsPerTable = 20_000;
  const exportOrder: Record<string, string[]> = {
    family_members: ["family_id", "user_id"],
    post_reactions: ["post_id", "user_id", "reaction"],
    notification_preferences: ["family_id", "user_id"],
  };

  async function readAllVisibleRows(table: string): Promise<unknown[]> {
    const rows: unknown[] = [];
    const orderColumns = exportOrder[table] ?? ["id"];

    for (let offset = 0; offset <= exportMaxRowsPerTable; offset += exportPageSize) {
      let query = caller.from(table).select("*");
      for (const column of orderColumns) {
        query = query.order(column, { ascending: true });
      }
      const { data, error } = await query.range(offset, offset + exportPageSize - 1);
      if (error) {
        console.error("account export query failed", { table, code: error.code });
        throw new Error("export_query_failed");
      }

      const page = data ?? [];
      if (offset === exportMaxRowsPerTable && page.length > 0) {
        throw new Error("export_table_limit_exceeded");
      }
      rows.push(...page);
      if (page.length < exportPageSize) return rows;
    }

    throw new Error("export_table_limit_exceeded");
  }
  const { data: { user }, error: authError } = await caller.auth.getUser();
  if (authError || !user) return response({ error: "unauthorized" }, 401);

  try {
    const { data: account, error: profileError } = await caller
      .from("profiles")
      .select("id, email, full_name, avatar_path, locale, created_at, updated_at")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;

    // These tables are intentionally limited to user-visible family workspace
    // data. RLS scopes each query to the caller's current memberships and
    // permissions. Invitation token hashes and audit internals are excluded.
    const tableNames = [
      "family_members",
      "families",
      "family_posts",
      "post_comments",
      "post_media",
      "post_reactions",
      "care_requests",
      "daily_checkins",
      "notifications",
      "notification_preferences",
    ] as const;

    const familyData: Record<string, unknown[]> = {};
    for (const table of tableNames) {
      familyData[table] = await readAllVisibleRows(table);
    }

    return response({
      schema_version: 1,
      exported_at: new Date().toISOString(),
      account,
      family_data: familyData,
      privacy: {
        scope: "Records visible to the authenticated account under current database permissions and row-level security",
        excluded: ["invitation token hashes", "audit internals"],
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "export_table_limit_exceeded") {
      return response({ error: "export_table_limit_exceeded", max_rows_per_table: exportMaxRowsPerTable }, 413);
    }
    console.error("account export failed", error);
    return response({ error: "export_failed" }, 500);
  }
});
