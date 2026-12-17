import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

const mocks = vi.hoisted(() => ({
  checkBetaEmail: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  navigate: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => options,
  useNavigate: () => mocks.navigate,
  Link: ({
    to,
    search,
    children,
    className,
  }: {
    to: string;
    search?: Record<string, string | undefined>;
    children: React.ReactNode;
    className?: string;
  }) => {
    const qs = search
      ? new URLSearchParams(
          Object.entries(search).filter(([, v]) => typeof v === "string") as [string, string][],
        ).toString()
      : "";
    return (
      <a href={qs ? `${to}?${qs}` : to} className={className}>
        {children}
      </a>
    );
  },
}));

vi.mock("@/lib/folio-beta.functions", () => ({
  checkBetaEmail: mocks.checkBetaEmail,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: mocks.subscribe,
      getSession: mocks.getSession,
      signInWithPassword: mocks.signInWithPassword,
      resetPasswordForEmail: mocks.resetPasswordForEmail,
      updateUser: mocks.updateUser,
    },
  },
}));

vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}));

import {
  formatRecoveryResult,
  formatSignInError,
  parseRecoveryLinkError,
  PRIVATE_BETA_NOTICE,
  resolveSafeRedirect,
  validateEmailField,
  validateResetPasswords,
} from "@/lib/folio-auth-helpers";
import { SignIn } from "@/routes/auth";
import { ResetPasswordPage } from "@/routes/reset-password";

const makeSession = (id: string) => ({ user: { id } }) as Session;
let authCallback: (event: AuthChangeEvent, session: Session | null) => void;

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/auth");
  mocks.subscribe.mockImplementation((fn) => {
    authCallback = fn;
    return { data: { subscription: { unsubscribe: mocks.unsubscribe } } };
  });
  mocks.checkBetaEmail.mockResolvedValue({ allowed: true });
  mocks.signInWithPassword.mockResolvedValue({ error: null });
  mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
  mocks.getSession.mockResolvedValue({ data: { session: makeSession("learner") }, error: null });
  mocks.updateUser.mockResolvedValue({ error: null });
  mocks.navigate.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("folio auth helpers", () => {
  it("validates relative-only post-login redirects and blocks open redirects or auth loops", () => {
    expect(resolveSafeRedirect("/")).toBe("/");
    expect(resolveSafeRedirect("/#room=bio")).toBe("/#room=bio");
    expect(resolveSafeRedirect("/?tab=results#lesson-1")).toBe("/?tab=results#lesson-1");
    expect(resolveSafeRedirect("https://evil.example/phish")).toBe("/");
    expect(resolveSafeRedirect("//evil.example/phish")).toBe("/");
    expect(resolveSafeRedirect("/\\evil.example")).toBe("/");
    expect(resolveSafeRedirect("javascript:alert(1)")).toBe("/");
    expect(resolveSafeRedirect("/auth")).toBe("/");
    expect(resolveSafeRedirect("/auth?redirect=/")).toBe("/");
    expect(resolveSafeRedirect("/reset-password")).toBe("/");
    expect(resolveSafeRedirect("/\u0000evil")).toBe("/");
    expect(resolveSafeRedirect(undefined)).toBe("/");
  });

  it("uses identical generic credential error copy to prevent enumeration", () => {
    const a = formatSignInError({ message: "Invalid login credentials", status: 400 });
    const b = formatSignInError({ message: "User not found", status: 400 });
    const c = formatSignInError({ message: "Email not confirmed", status: 400 });
    expect(a).toBe(b);
    expect(b).toBe(c);
    expect(a).not.toMatch(/not found|unconfirmed|invalid login credentials/i);
    expect(formatSignInError({ message: "Too many requests", status: 429 })).toMatch(/too many/i);
    expect(formatSignInError({ message: "Failed to fetch" })).toMatch(/unavailable/i);
  });

  it("returns non-enumerating recovery messages and parses expired/invalid link errors", () => {
    expect(formatRecoveryResult(null).kind).toBe("sent");
    expect(formatRecoveryResult({ message: "User not found", status: 400 }).kind).toBe("sent");
    expect(
      formatRecoveryResult({
        message: "For security purposes, you can only request this once every 60 seconds",
        status: 429,
      }).kind,
    ).toBe("cooldown");

    expect(
      parseRecoveryLinkError(
        "",
        "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
      ),
    ).toMatchObject({ kind: "expired" });
    expect(parseRecoveryLinkError("?error=invalid_request", "")).toMatchObject({ kind: "invalid" });
    expect(parseRecoveryLinkError("", "")).toBeNull();
  });

  it("validates email and reset password fields", () => {
    expect(validateEmailField("")).toBeTruthy();
    expect(validateEmailField("not-an-email")).toBeTruthy();
    expect(validateEmailField("student@example.edu")).toBeNull();
    expect(validateResetPasswords("short", "short").passwordError).toMatch(/8 characters/);
    expect(validateResetPasswords("longenough", "different").confirmError).toMatch(/do not match/);
    expect(validateResetPasswords("longenough", "longenough")).toEqual({
      passwordError: null,
      confirmError: null,
    });
  });
});

describe("SignIn (/auth) experience", () => {
  it("renders a single focused invite-only sign-in form with password-manager attributes and offline escape", () => {
    render(<SignIn />);
    expect(screen.getByText(PRIVATE_BETA_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sign in to Folio" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /sign up|create account/i }),
    ).not.toBeInTheDocument();

    const form = screen.getByRole("button", { name: "Sign in" }).closest("form");
    expect(form).toHaveAttribute("novalidate");

    const email = screen.getByLabelText("Email");
    expect(email).toHaveAttribute("autocomplete", "username");
    expect(email).toHaveAttribute("inputmode", "email");
    expect(email).toHaveAttribute("autocapitalize", "none");
    expect(email).toHaveAttribute("spellcheck", "false");

    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("autocomplete", "current-password");
    expect(password).toHaveAttribute("autocapitalize", "none");
    expect(password).toHaveAttribute("spellcheck", "false");

    expect(screen.getByRole("link", { name: "Continue to study workspace" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("supports accessible show/hide password toggle, Caps Lock indicator, inline validation and focus management", () => {
    render(<SignIn />);
    const email = screen.getByLabelText("Email");
    const password = screen.getByLabelText("Password");
    const toggle = screen.getByRole("button", { name: "Show password" });

    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(toggle.className).toContain("min-h-[44px]");
    expect(toggle.className).toContain("min-w-[44px]");
    expect(toggle.querySelector("svg")).not.toBeNull();

    fireEvent.click(toggle);
    expect(password).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Caps Lock indicator on keydown / keyup
    const capsOnEvent = new KeyboardEvent("keydown", { key: "A", bubbles: true });
    Object.defineProperty(capsOnEvent, "getModifierState", {
      value: (k: string) => k === "CapsLock",
    });
    fireEvent(password, capsOnEvent);
    expect(screen.getByText(/Caps Lock is on/i)).toBeInTheDocument();

    const capsOffEvent = new KeyboardEvent("keyup", { key: "a", bubbles: true });
    Object.defineProperty(capsOffEvent, "getModifierState", { value: () => false });
    fireEvent(password, capsOffEvent);
    expect(screen.queryByText(/Caps Lock is on/i)).not.toBeInTheDocument();

    // Empty submit validates inline and focuses Email
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveAttribute("aria-describedby", "email-error");
    expect(document.activeElement).toBe(email);
    expect(mocks.checkBetaEmail).not.toHaveBeenCalled();

    // Valid email, empty password focuses Password
    fireEvent.change(email, { target: { value: "invited@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(email).not.toHaveAttribute("aria-invalid");
    expect(password).toHaveAttribute("aria-invalid", "true");
    expect(document.activeElement).toBe(password);
  });

  it("prevents double submits while in-flight and shows generic error on failed credentials", async () => {
    let finishSignIn!: (value: unknown) => void;
    mocks.signInWithPassword.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishSignIn = resolve;
        }),
    );
    render(<SignIn />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "invited@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong-pass" } });

    const submit = screen.getByRole("button", { name: "Sign in" });
    const form = submit.closest("form")!;
    fireEvent.click(submit);
    fireEvent.submit(form);

    await waitFor(() => expect(mocks.signInWithPassword).toHaveBeenCalledTimes(1));
    expect(form).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: /Signing in/i })).toBeDisabled();

    await act(async () => {
      finishSignIn({ error: { message: "Invalid login credentials", status: 400 } });
    });

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Email or password is incorrect"),
    );
    expect(screen.getByRole("status")).not.toHaveTextContent("Invalid login credentials");
  });

  it("validates post-login redirect targets safely", async () => {
    window.history.replaceState(null, "", "/auth?redirect=https://evil.example/steal");
    const first = render(<SignIn />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "invited@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret123" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/", replace: true }));
    first.unmount();

    mocks.navigate.mockClear();
    window.history.replaceState(null, "", "/auth?next=%2F%23room%3Dbio");
    render(<SignIn />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "invited@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret123" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({ href: "/#room=bio", replace: true }),
    );
  });

  it("carries typed email into inline Forgot password mode and enforces 60s resend cooldown", async () => {
    vi.useFakeTimers();
    render(<SignIn />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "learner@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));

    expect(screen.getByRole("heading", { name: "Reset your password" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("learner@example.com");
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.checkBetaEmail).toHaveBeenCalledWith({ data: { email: "learner@example.com" } });
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith("learner@example.com", {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    expect(screen.getByRole("status")).toHaveTextContent(/password reset link/i);

    const cooldownBtn = screen.getByRole("button", { name: /Resend link in 60s/i });
    expect(cooldownBtn).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByRole("button", { name: /Resend link in 30s/i })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByRole("button", { name: "Resend reset link" })).toBeEnabled();

    // Returning to Sign in preserves email
    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect(screen.getByRole("heading", { name: "Sign in to Folio" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("learner@example.com");
  });
});

describe("ResetPasswordPage (/reset-password) experience", () => {
  it("handles expired recovery link parameters cleanly and links to inline recovery", () => {
    window.history.replaceState(
      null,
      "",
      "/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
    );
    render(<ResetPasswordPage />);
    act(() => authCallback("INITIAL_SESSION", null));

    expect(screen.getByRole("status")).toHaveTextContent(/expired/i);
    expect(screen.queryByRole("button", { name: "Save new password" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Request a new reset link" })).toHaveAttribute(
      "href",
      "/auth?mode=forgot",
    );
    expect(window.location.hash).toBe("");
  });

  it("validates new passwords inline with aria-invalid, focus management, and show/hide toggles", async () => {
    window.history.replaceState(null, "", "/reset-password");
    render(<ResetPasswordPage />);
    act(() => authCallback("PASSWORD_RECOVERY", makeSession("learner")));

    const newInput = screen.getByLabelText("New password");
    const confirmInput = screen.getByLabelText("Confirm new password");
    expect(newInput).toHaveAttribute("autocomplete", "new-password");
    expect(confirmInput).toHaveAttribute("autocomplete", "new-password");

    // Toggle visibility
    fireEvent.click(screen.getByRole("button", { name: "Show new password" }));
    expect(newInput).toHaveAttribute("type", "text");

    // Short password focuses New password
    fireEvent.change(newInput, { target: { value: "short" } });
    fireEvent.change(confirmInput, { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Save new password" }));
    expect(newInput).toHaveAttribute("aria-invalid", "true");
    expect(document.activeElement).toBe(newInput);
    expect(mocks.updateUser).not.toHaveBeenCalled();

    // Mismatch focuses Confirm new password
    fireEvent.change(newInput, { target: { value: "valid-password-123" } });
    fireEvent.change(confirmInput, { target: { value: "different-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Save new password" }));
    expect(confirmInput).toHaveAttribute("aria-invalid", "true");
    expect(document.activeElement).toBe(confirmInput);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});
