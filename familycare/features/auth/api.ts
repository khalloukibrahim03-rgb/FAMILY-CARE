// All Supabase Auth calls live here; screens never touch the client directly.
import { supabase } from "@/services/supabase/client";
import { getAuthCallbackParams } from "./deepLinks";
import type { Session } from "@supabase/supabase-js";
import type {
  ResetPasswordInput,
  ResetRequestInput,
  SignInInput,
  SignUpInput,
} from "./schemas";

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function signIn(input: SignInInput): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: normalizeEmail(input.email),
    password: input.password,
  });
  if (error) throw error;
}

export async function signUp(input: SignUpInput): Promise<Session | null> {
  const { data, error } = await supabase.auth.signUp({
    email: normalizeEmail(input.email),
    password: input.password,
    options: {
      data: { full_name: input.fullName.trim() },
      emailRedirectTo: "familycare://auth/callback",
    },
  });
  if (error) throw error;

  // Supabase intentionally returns an obfuscated user with no identities
  // when this email already belongs to an OAuth account. No email is sent.
  // Treat it as an existing account rather than falsely claiming success.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw Object.assign(new Error("An account with this email already exists."), {
      code: "email_exists",
    });
  }

  // When email confirmation is disabled, Supabase returns an active session.
  // The UI should continue into the app instead of asking the user to check email.
  return data.session;
}

export async function requestPasswordReset(input: ResetRequestInput): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(input.email), {
    redirectTo: "familycare://reset-password",
  });
  if (error) throw error;
}

export async function updatePassword(input: ResetPasswordInput): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: input.password });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function handleRecoveryUrl(url: string): Promise<boolean> {
  const { accessToken, refreshToken, code } = getAuthCallbackParams(url);
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return true;
  }
  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) throw error;
    return true;
  }
  return false;
}

export function mapAuthError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? "";
  const message = (error as { message?: string } | null)?.message ?? "";
  if (code === "email_not_confirmed" || /email not confirmed/i.test(message)) {
    return "auth.error.emailNotConfirmed";
  }
  if (
    code === "invalid_credentials" ||
    /invalid login credentials/i.test(message)
  ) {
    return "auth.error.invalidCredentials";
  }
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    /already (registered|exists)/i.test(message)
  ) {
    return "auth.error.emailInUse";
  }
  if (
    code === "over_request_rate_limit" ||
    code === "over_email_send_rate_limit" ||
    /rate limit|too many requests/i.test(message)
  ) {
    return "auth.error.rateLimited";
  }
  return "common.error";
}
