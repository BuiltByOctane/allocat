import { describe, it, expect, vi, beforeEach } from "vitest";

/** Email verification: signup/login hand off to /auth/verify, the code signs in. */

const auth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  verifyOtp: vi.fn(),
  resend: vi.fn(),
};

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "https://app.example" }),
}));
const redirect = vi.fn((to: string) => {
  throw new Error(`REDIRECT ${to}`);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

import { login, resendSignupCode, signup, verifySignupCode } from "./auth";

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

beforeEach(() => vi.clearAllMocks());

describe("signup", () => {
  it("rejects a malformed email before calling Supabase", async () => {
    const res = await signup(form({ email: "name@gmail", password: "secret1", full_name: "A" }));
    expect(res).toEqual({ error: "Please enter a valid email address." });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("asks for the code when there is no session (Confirm email on)", async () => {
    auth.signUp.mockResolvedValue({ data: { user: {}, session: null }, error: null });
    const res = await signup(form({ email: " Name@Gmail.com ", password: "secret1", full_name: " A " }));
    expect(res).toEqual({ verifyEmail: "name@gmail.com" });
    expect(auth.signUp).toHaveBeenCalledWith({
      email: "name@gmail.com",
      password: "secret1",
      options: { data: { full_name: "A" }, emailRedirectTo: "https://app.example/auth/callback" },
    });
  });

  it("goes to onboarding when Supabase returns a session (Confirm email off)", async () => {
    auth.signUp.mockResolvedValue({ data: { user: {}, session: {} }, error: null });
    await expect(signup(form({ email: "a@b.co", password: "secret1", full_name: "A" }))).rejects.toThrow(
      "REDIRECT /onboarding",
    );
  });
});

describe("login", () => {
  it("resends the code and asks for it when the address is unconfirmed", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed", message: "Email not confirmed" } });
    auth.resend.mockResolvedValue({ error: null });
    const res = await login(form({ email: "a@b.co", password: "x" }));
    expect(res).toEqual({ verifyEmail: "a@b.co" });
    expect(auth.resend).toHaveBeenCalledWith(expect.objectContaining({ type: "signup", email: "a@b.co" }));
  });

  it("passes other errors through", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials", message: "Invalid login credentials" } });
    expect(await login(form({ email: "a@b.co", password: "x" }))).toEqual({ error: "Invalid login credentials" });
    expect(auth.resend).not.toHaveBeenCalled();
  });
});

describe("verifySignupCode", () => {
  it("a correct code signs in and goes to onboarding", async () => {
    auth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
    await expect(verifySignupCode(form({ email: "a@b.co", code: "123 456" }))).rejects.toThrow("REDIRECT /onboarding");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: "a@b.co", token: "123456", type: "email" });
  });

  it("a wrong code returns a friendly error", async () => {
    auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: { code: "otp_expired" } });
    const res = await verifySignupCode(form({ email: "a@b.co", code: "000000" }));
    expect(res && "error" in res && res.error).toMatch(/wrong or has expired/);
  });

  it("a short code never reaches Supabase", async () => {
    expect(await verifySignupCode(form({ email: "a@b.co", code: "12" }))).toEqual({
      error: "Enter the code from the email.",
    });
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
});

describe("resendSignupCode", () => {
  it("resends a signup email", async () => {
    auth.resend.mockResolvedValue({ error: null });
    expect(await resendSignupCode("A@B.co")).toEqual({ ok: true });
    expect(auth.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "a@b.co",
      options: { emailRedirectTo: "https://app.example/auth/callback" },
    });
  });
});
