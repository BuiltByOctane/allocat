"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { INVALID_EMAIL_MSG, isValidEmail, normalizeCode, normalizeEmail } from "@/lib/auth/email";

/**
 * `verifyEmail`: the account exists but its address is not confirmed yet: the
 * page sends the user to `/auth/verify` to type the emailed code. Supabase
 * ("Confirm email" on) gives no session until then. Success redirects instead.
 */
export type AuthActionResult = { error: string } | { verifyEmail: string } | undefined;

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

export async function signup(formData: FormData): Promise<AuthActionResult> {
  const email = normalizeEmail((formData.get("email") as string) ?? "");
  const password = formData.get("password") as string;
  const fullName = ((formData.get("full_name") as string) ?? "").trim();

  if (!isValidEmail(email)) {
    return { error: INVALID_EMAIL_MSG };
  }

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
      },
      emailRedirectTo: await emailRedirectTo(),
    },
  });

  if (error) {
    return { error: error.message };
  }

  // No session = "Confirm email" is on: prove the address with the emailed code.
  if (!data.session) {
    return { verifyEmail: email };
  }

  revalidatePath("/", "layout");
  redirect("/onboarding");
}

/** Confirm a new account with the code from the signup email; signs the user in. */
export async function verifySignupCode(formData: FormData): Promise<AuthActionResult> {
  const email = normalizeEmail((formData.get("email") as string) ?? "");
  const code = normalizeCode((formData.get("code") as string) ?? "");
  if (code.length < 6) {
    return { error: "Enter the code from the email." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });

  if (error || !data.session) {
    return { error: CODE_ERROR_MSG };
  }

  revalidatePath("/", "layout");
  redirect("/onboarding");
}

/** Email a new signup code. Supabase rate-limits resends per address. */
export async function resendSignupCode(email: string): Promise<{ ok: true } | { error: string }> {
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: normalizeEmail(email),
    options: { emailRedirectTo: await emailRedirectTo() },
  });
  if (error) {
    return { error: error.message };
  }
  return { ok: true };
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
