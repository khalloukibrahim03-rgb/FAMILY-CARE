import { strict as assert } from "node:assert";

const projectRef = process.env.SUPABASE_PROJECT_REF ?? "";
const accessToken = process.env.SUPABASE_ACCESS_TOKEN ?? "";

assert.match(projectRef, /^[a-z0-9]{20}$/i, "SUPABASE_PROJECT_REF must be set");
assert.ok(accessToken, "SUPABASE_ACCESS_TOKEN must be set");

const headers = {
  Authorization: `Bearer ${accessToken}`,
};

async function getJson(path) {
  const response = await fetch(`https://api.supabase.com/v1${path}`, { headers });
  if (!response.ok) {
    throw new Error(`Supabase Management API ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

const auth = await getJson(`/projects/${projectRef}/config/auth`);
const leakedPasswordProtection =
  auth.security_leaked_password_protection ??
  auth.security_password_leaked_password_protection ??
  auth.password_leaked_password_protection ??
  auth.hibp_enabled;
assert.equal(leakedPasswordProtection, true, "Supabase Auth leaked-password protection must be enabled");

const minimumLength =
  Number(auth.password_min_length ?? auth.passwordMinimumLength ?? auth.password_minimum_length);
assert.ok(minimumLength >= 12, "Supabase Auth minimum password length must be at least 12");

const requiredCharacters =
  auth.password_required_characters ??
  auth.passwordRequiredCharacters ??
  auth.password_requirements ??
  auth.passwordRequirements ??
  "";
assert.match(String(requiredCharacters), /lower_upper_letters_digits/i, "Supabase Auth must require mixed-case letters and digits");

const functions = await getJson(`/projects/${projectRef}/functions`);
const deployed = new Set(functions.map((item) => item.slug ?? item.name));
assert.ok(deployed.has("delete-account"), "delete-account Edge Function is not deployed");
assert.ok(deployed.has("export-account"), "export-account Edge Function is not deployed");

console.log("Backend release gate passed (password policy and account lifecycle functions verified).");
