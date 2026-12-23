import { describe, it, expect, vi, beforeEach } from "vitest";

/** Email verification: signup/login hand off to /auth/verify, the code signs in. */

const auth = {
  signInWithOtp: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  signInWithPassword: vi.fn(),
  verifyOtp: vi.fn(),
  resend: vi.fn(),
};

let profile: { is_onboarded: boolean } | null = null;
const from = () => ({
  select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile, error: null }) }) }),
});

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth, from }) }));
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

beforeEach(() => {
  vi.resetAllMocks();
  redirect.mockImplementation((to: string) => {
    throw new Error(`REDIRECT ${to}`);
  });
  profile = null;
});

describe("signup", () => {
  it("rejects a malformed email before calling Supabase", async () => {
    const res = await signup(form({ email: "name@gmail", password: "secret1", full_name: "A" }));
    expect(res).toEqual({ error: "Please enter a valid email address." });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("emails a code and never signs in or stores the password", async () => {
    auth.signInWithOtp.mockResolvedValue({ data: { user: null, session: null }, error: null });
    const res = await signup(form({ email: " Name@Gmail.com ", password: "secret1", full_name: " A " }));
    expect(res).toEqual({ verifyEmail: "name@gmail.com" });
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "name@gmail.com",
      options: {
        shouldCreateUser: true,
        data: { full_name: "A" },
        emailRedirectTo: "https://app.example/auth/callback",
      },
    });
    expect(redirect).not.toHaveBeenCalled();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("rejects a short password and shows send failures", async () => {
    expect(await signup(form({ email: "a@b.co", password: "123", full_name: "A" }))).toHaveProperty("error");
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    auth.signInWithOtp.mockResolvedValue({ error: { message: "rate limit" } });
    expect(await signup(form({ email: "a@b.co", password: "secret1", full_name: "A" }))).toEqual({ error: "rate limit" });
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
  const good = { email: "a@b.co", code: "123 456", password: "secret1" };
  const verified = { data: { session: {}, user: { id: "u1" } }, error: null };

  it("a correct code saves the password and goes to onboarding", async () => {
    auth.verifyOtp.mockResolvedValue(verified);
    auth.updateUser.mockResolvedValue({ error: null });
    await expect(verifySignupCode(form(good))).rejects.toThrow("REDIRECT /onboarding");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: "a@b.co", token: "123456", type: "email" });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "secret1" });
  });

  it("an already onboarded account goes to the dashboard", async () => {
    profile = { is_onboarded: true };
    auth.verifyOtp.mockResolvedValue(verified);
    auth.updateUser.mockResolvedValue({ error: { code: "same_password", message: "same" } });
    await expect(verifySignupCode(form(good))).rejects.toThrow("REDIRECT /dashboard");
  });

  it("a wrong code never touches the password", async () => {
    auth.verifyOtp.mockResolvedValue({ data: { session: null, user: null }, error: { code: "otp_expired" } });
    const res = await verifySignupCode(form(good));
    expect(res && "error" in res && res.error).toMatch(/wrong or has expired/);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("signs back out when the password cannot be saved", async () => {
    auth.verifyOtp.mockResolvedValue(verified);
    auth.updateUser.mockResolvedValue({ error: { code: "weak_password", message: "Too weak." } });
    expect(await verifySignupCode(form(good))).toHaveProperty("error");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("a short code or missing password does not spend the code", async () => {
    expect(await verifySignupCode(form({ ...good, code: "12" }))).toHaveProperty("error");
    expect(await verifySignupCode(form({ email: "a@b.co", code: "123456" }))).toHaveProperty("error");
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
});

describe("resendSignupCode", () => {
  it("emails another code", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    expect(await resendSignupCode("A@B.co")).toEqual({ ok: true });
    expect(auth.signInWithOtp).toHaveBeenCalledWith(expect.objectContaining({ email: "a@b.co" }));
  });
});
