import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anonKey || !serviceKey) throw new Error("Local Supabase environment is incomplete");

const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
const password = `Local-E2E-${crypto.randomUUID()}-Aa9!`;
const createdUsers = [];
const createdFamilies = [];
const clients = new Map();

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
async function createTestUser(label) {
  const email = `phase7-${label}-${crypto.randomUUID()}@example.invalid`;
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: `Phase 7 ${label}` },
  });
  if (error) throw error;
  createdUsers.push(data.user.id);
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signed = await client.auth.signInWithPassword({ email, password });
  if (signed.error) throw signed.error;
  clients.set(data.user.id, { client, token: signed.data.session.access_token, email });
  return { id: data.user.id, ...clients.get(data.user.id) };
}
async function createFamily(user, name) {
  const { data, error } = await user.client.rpc("create_family", { p_name: name, p_timezone: "UTC" });
  if (error) throw error;
  createdFamilies.push(data);
  return data;
}
async function upload(bucket, path) {
  const { error } = await admin.storage.from(bucket).upload(path, new Blob(["phase7-test-object"], { type: "image/png" }), {
    contentType: "image/png", upsert: true,
  });
  if (error) throw error;
}
async function invoke(functionName, user) {
  const response = await fetch(`${url}/functions/v1/${functionName}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${user.token}`,
      apikey: anonKey,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

try {
  // 1) Two independent families and an invitation accepted by the exact invited email.
  const ownerA = await createTestUser("owner-a");
  const memberB = await createTestUser("member-b");
  const ownerC = await createTestUser("owner-c");
  const familyA = await createFamily(ownerA, "Phase 7 Family A");
  const familyC = await createFamily(ownerC, "Phase 7 Isolated Family C");

  const invite = await ownerA.client.rpc("create_invitation", {
    p_family_id: familyA,
    p_email: memberB.email,
    p_role: "member",
  });
  if (invite.error) throw invite.error;
  const accepted = await memberB.client.rpc("accept_invitation", { p_token: invite.data });
  if (accepted.error) throw accepted.error;
  assert(accepted.data === familyA, "Invitation acceptance returned the wrong family");

  const { data: memberRows, error: memberError } = await admin
    .from("family_members").select("family_id,user_id").eq("family_id", familyA);
  if (memberError) throw memberError;
  assert(memberRows.some((row) => row.user_id === memberB.id), "Invited user was not added to the family");

  // 2) Account export must include the caller's family and exclude an unrelated tenant.
  const exported = await invoke("export-account", ownerA);
  assert(exported.response.status === 200, `export-account returned HTTP ${exported.response.status}: ${JSON.stringify(exported.body)}`);
  assert(exported.body.account?.id === ownerA.id, "Export account identity does not match caller");
  const exportedFamilies = exported.body.family_data?.families ?? [];
  assert(exportedFamilies.some((family) => family.id === familyA), "Export omitted the caller's family");
  assert(!exportedFamilies.some((family) => family.id === familyC), "Export leaked an unrelated family's data");
  const serializedExport = JSON.stringify(exported.body);
  assert(!serializedExport.includes(ownerC.email), "Export leaked the unrelated account email");

  // 3) Delete a dedicated synthetic owner and verify Auth plus all three private Storage prefixes.
  const deleteUser = await createTestUser("delete-target");
  const deleteFamily = await createFamily(deleteUser, "Phase 7 Deletion Family");
  await upload("avatars", `${deleteUser.id}/avatar.png`);
  await upload("feedback-screenshots", `${deleteUser.id}/feedback.png`);
  await upload("family-media", `${deleteFamily}/phase7-test/media.png`);

  const deletion = await invoke("delete-account", deleteUser);
  assert(deletion.response.status === 200 && deletion.body.ok === true,
    `delete-account failed: HTTP ${deletion.response.status} ${JSON.stringify(deletion.body)}`);

  const authLookup = await admin.auth.admin.getUserById(deleteUser.id);
  assert(authLookup.error, "Deleted Auth user still exists");

  for (const [bucket, prefix] of [
    ["avatars", deleteUser.id],
    ["feedback-screenshots", deleteUser.id],
    ["family-media", deleteFamily],
  ]) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 100 });
    if (error) throw error;
    assert(!data?.length, `Storage objects remain in ${bucket}/${prefix}`);
  }

  console.log("PASS: invitation creation and acceptance");
  console.log("PASS: account export is scoped to the authenticated tenant");
  console.log("PASS: account deletion removes Auth user and avatar/feedback/family media");
} finally {
  // Best-effort cleanup is local-stack-only. Auth deletion cascades all remaining rows.
  for (const userId of createdUsers) {
    try { await admin.auth.admin.deleteUser(userId); } catch { /* already deleted */ }
  }
}
