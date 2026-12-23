"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { INVALID_EMAIL_MSG, isValidEmail, normalizeCode, normalizeEmail } from "@/lib/auth/email";

/**
 * `verifyEmail`: a code was emailed and nobody is signed in yet: the page sends
 * the user to `/auth/verify` to type it. Success redirects instead.
 */
export type AuthActionResult = { error: string } | { verifyEmail: string } | undefined;

const MIN_PASSWORD = 6;
const SHORT_PASSWORD_MSG = "Password must be at least 6 characters.";
const CODE_ERROR_MSG = "That code is wrong or has expired. Check the latest email or send a new code.";

/** The confirmation email's fallback link lands on this site's /auth/callback. */
async function emailRedirectTo(): Promise<string | undefined> {
  const origin = (await headers()).get("origin");
  return origin ? `${origin}/auth/callback` : undefined;
}

export async function login(formData: FormData): Promise<AuthActionResult> {
  const email = normalizeEmail((formData.get("email") as string) ?? "");
  const password = formData.get("password") as string;

  const supabase = await createClient();

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    // Signed up but never entered the code: send a fresh one and go verify.
    if (error.code === "email_not_confirmed") {
      await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: await emailRedirectTo() },
      });
      return { verifyEmail: email };
    }
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

/**
 * Email a one-time code, creating the account if the address is new. A new
 * account has no usable password until the code is entered, so a made-up
 * address can never sign in. Works whether or not "Confirm email" is on:
 * `signUp` with a password would hand out a session while it is off.
 */
async function sendCode(email: string, fullName?: string): Promise<{ ok: true } | { error: string }> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      ...(fullName ? { data: { full_name: fullName } } : {}),
      emailRedirectTo: await emailRedirectTo(),
    },
  });
  return error ? { error: error.message } : { ok: true };
}

/** Step 1 of signup: check the form and email the code. The password is set in step 2. */
export async function signup(formData: FormData): Promise<AuthActionResult> {
  const email = normalizeEmail((formData.get("email") as string) ?? "");
  const password = (formData.get("password") as string) ?? "";
  const fullName = ((formData.get("full_name") as string) ?? "").trim();

  if (!isValidEmail(email)) {
    return { error: INVALID_EMAIL_MSG };
  }
  if (password.length < MIN_PASSWORD) {
    return { error: SHORT_PASSWORD_MSG };
  }

  const res = await sendCode(email, fullName);
  return "error" in res ? res : { verifyEmail: email };
}

/** Step 2 of signup: the code proves the address, then the password is saved. */
export async function verifySignupCode(formData: FormData): Promise<AuthActionResult> {
  const email = normalizeEmail((formData.get("email") as string) ?? "");
  const code = normalizeCode((formData.get("code") as string) ?? "");
  const password = (formData.get("password") as string) ?? "";
  if (code.length < 6) {
    return { error: "Enter the code from the email." };
  }
  // Checked before the code is spent: a code works only once.
  if (password.length < MIN_PASSWORD) {
    return { error: SHORT_PASSWORD_MSG };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });

  if (error || !data.session || !data.user) {
    return { error: CODE_ERROR_MSG };
  }

  const { error: passwordError } = await supabase.auth.updateUser({ password });
  if (passwordError && passwordError.code !== "same_password") {
    // Without a password the user could not sign in again, so do not go on.
    await supabase.auth.signOut({ scope: "local" });
    return { error: `${passwordError.message} Send a new code to try again.` };
  }

  // The address may already have had an account (e.g. from Google sign-in).
  const { data: profile } = await supabase
    .from("profiles")
    .select("is_onboarded")
    .eq("id", data.user.id)
    .maybeSingle();

  revalidatePath("/", "layout");
  redirect(profile?.is_onboarded ? "/dashboard" : "/onboarding");
}

/** Email a new signup code. Supabase rate-limits resends per address. */
export async function resendSignupCode(email: string): Promise<{ ok: true } | { error: string }> {
  const address = normalizeEmail(email);
  if (!isValidEmail(address)) {
    return { error: INVALID_EMAIL_MSG };
  }
  return sendCode(address);
}

/**
 * Clears the server session cookie. Does NOT redirect - the client must wipe its
 * local state (`clearClientSession()`) and then hard-navigate, so the in-memory
 * React Query cache and the previous user's IndexedDB data don't leak into the
 * next account on the same device.
 */
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
}

/**
 * Permanently deletes the signed-in user's account and all associated data.
 *
 * Required by Google Play's account-deletion policy. Deleting the auth user
 * cascades (every public.* table has `user_id ... references auth.users(id)
 * on delete cascade`) so all of the user's rows are removed server-side. The
 * service-role client is needed because `auth.admin.deleteUser` is privileged.
 *
 * Returns instead of redirecting so the client can wipe the local IDB cache
 * (`clearDB()`) before navigating away.
 */
export async function deleteAccount(): Promise<{ ok: true } | { error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();
  if (userErr || !user) {
    return { error: "Not authenticated." };
  }

  const admin = createServiceClient();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    return { error: error.message };
  }

  // Session cookie now points at a deleted user; clear it. The user is already
  // gone, so ignore any error from sign-out.
  try {
    await supabase.auth.signOut();
  } catch {
    /* ignore */
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
