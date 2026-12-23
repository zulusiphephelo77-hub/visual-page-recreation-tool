import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AuthSpinner, PasswordField } from "@/components/auth/PasswordField";
import { supabase } from "@/integrations/supabase/client";
import {
  formatRecoveryResult,
  formatSignInError,
  PRIVATE_BETA_NOTICE,
  readAuthPageParams,
  RESEND_COOLDOWN_SECONDS,
  resolveSafeRedirect,
  validateEmailField,
  validateSignInPasswordField,
  type AuthMode,
} from "@/lib/folio-auth-helpers";

type AuthSearch = {
  mode?: "forgot";
  redirect?: string;
  next?: string;
};

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): AuthSearch => {
    const out: AuthSearch = {};
    if (search["mode"] === "forgot" || search["mode"] === "recovery") {
      out.mode = "forgot";
    }
    if (typeof search["redirect"] === "string") {
      out.redirect = search["redirect"];
    }
    if (typeof search["next"] === "string") {
      out.next = search["next"];
    }
    return out;
  },
  head: () => ({
    meta: [
      { title: "Sign in · Folio" },
      {
        name: "description",
        content: "Sign in to Folio for invited private beta live tutoring and cross-device sync.",
      },
      { property: "og:title", content: "Sign in · Folio" },
      {
        property: "og:description",
        content: "Sign in to Folio for invited private beta live tutoring and cross-device sync.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,follow" },
    ],
    links: [{ rel: "canonical", href: "https://visual-page-recreation-tool.lovable.app/auth" }],
  }),
  component: SignIn,
});

type StatusBanner = {
  tone: "idle" | "info" | "success" | "error";
  message: string;
};

export function SignIn() {
  const navigate = useNavigate();
  const initialParams = useRef<{ mode: AuthMode; redirectTo: string } | null>(null);
  if (!initialParams.current) {
    initialParams.current =
      typeof window !== "undefined"
        ? readAuthPageParams(window.location.search)
        : { mode: "sign_in", redirectTo: "/" };
  }

  const [mode, setMode] = useState<AuthMode>(initialParams.current.mode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<StatusBanner>({ tone: "idle", message: "" });
  const [recoverySent, setRecoverySent] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const ownerRef = useRef({ active: false, generation: 0, submitting: false });
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const statusRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const owner = ownerRef.current;
    owner.active = true;
    return () => {
      owner.active = false;
      owner.generation++;
    };
  }, []);

  useEffect(() => {
    if (!cooldownUntil) {
      setCooldownSeconds(0);
      return;
    }
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownSeconds(remaining);
      if (remaining <= 0) {
        setCooldownUntil(0);
      }
    };
    updateRemaining();
    const interval = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(interval);
  }, [cooldownUntil]);

  function startCooldown(seconds = RESEND_COOLDOWN_SECONDS) {
    setCooldownUntil(Date.now() + seconds * 1000);
    setCooldownSeconds(seconds);
  }

  function focusStatus() {
    queueMicrotask(() => {
      if (ownerRef.current.active) {
        statusRef.current?.focus();
      }
    });
  }

  function switchMode(nextMode: AuthMode) {
    if (ownerRef.current.submitting || busy || mode === nextMode) return;
    ownerRef.current.generation++;
    setMode(nextMode);
    setShowPassword(false);
    setEmailError(null);
    setPasswordError(null);
    setStatus({ tone: "idle", message: "" });
    if (nextMode === "forgot_password") {
      setPassword("");
    }
    queueMicrotask(() => {
      if (!ownerRef.current.active) return;
      if (nextMode === "forgot_password" || !email.trim()) {
        emailRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
    });
  }

  async function verifyInvite(
    targetEmail: string,
  ): Promise<{ allowed: boolean; message?: string }> {
    const { checkBetaEmail } = await import("@/lib/folio-beta.functions");
    return checkBetaEmail({ data: { email: targetEmail } });
  }

  async function handleSignIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const owner = ownerRef.current;
    if (!owner.active || owner.submitting || busy) return;

    const nextEmailError = validateEmailField(email);
    const nextPasswordError = validateSignInPasswordField(password);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (nextEmailError || nextPasswordError) {
      setStatus({ tone: "idle", message: "" });
      if (nextEmailError) {
        emailRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
      return;
    }

    const cleanEmail = email.trim();
    const generation = owner.generation;
    const owns = () => owner.active && owner.generation === generation;

    owner.submitting = true;
    setBusy(true);
    setStatus({ tone: "idle", message: "" });

    try {
      const invite = await verifyInvite(cleanEmail);
      if (!owns()) return;
      if (!invite.allowed) {
        setStatus({
          tone: "error",
          message: invite.message || PRIVATE_BETA_NOTICE,
        });
        focusStatus();
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (!owns()) return;
      if (error) {
        setStatus({ tone: "error", message: formatSignInError(error) });
        focusStatus();
        return;
      }

      const target = resolveSafeRedirect(
        typeof window !== "undefined"
          ? readAuthPageParams(window.location.search).redirectTo
          : initialParams.current?.redirectTo,
        "/",
      );
      if (target === "/") {
        await navigate({ to: "/", replace: true });
      } else {
        await navigate({ href: target, replace: true });
      }
    } catch {
      if (owns()) {
        setStatus({
          tone: "error",
          message: "Sign-in unavailable. Saved study materials remain available.",
        });
        focusStatus();
      }
    } finally {
      owner.submitting = false;
      if (owner.active) setBusy(false);
    }
  }

  async function handleRecovery(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const owner = ownerRef.current;
    if (!owner.active || owner.submitting || busy || cooldownSeconds > 0) return;

    const nextEmailError = validateEmailField(email);
    setEmailError(nextEmailError);
    if (nextEmailError) {
      setStatus({ tone: "idle", message: "" });
      emailRef.current?.focus();
      return;
    }

    const cleanEmail = email.trim();
    const generation = owner.generation;
    const owns = () => owner.active && owner.generation === generation;

    owner.submitting = true;
    setBusy(true);
    setStatus({ tone: "idle", message: "" });

    try {
      const invite = await verifyInvite(cleanEmail);
      if (!owns()) return;
      if (!invite.allowed) {
        setStatus({
          tone: "error",
          message: invite.message || PRIVATE_BETA_NOTICE,
        });
        focusStatus();
        return;
      }

      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (!owns()) return;

      const outcome = formatRecoveryResult(error);
      if (outcome.kind === "sent") {
        setRecoverySent(true);
        startCooldown(RESEND_COOLDOWN_SECONDS);
        setStatus({ tone: "success", message: outcome.message });
      } else if (outcome.kind === "cooldown") {
        startCooldown(RESEND_COOLDOWN_SECONDS);
        setStatus({ tone: "error", message: outcome.message });
        focusStatus();
      } else {
        setStatus({ tone: "error", message: outcome.message });
        focusStatus();
      }
    } catch {
      if (owns()) {
        setStatus({
          tone: "error",
          message:
            "Password recovery is temporarily unavailable. Saved study materials remain available.",
        });
        focusStatus();
      }
    } finally {
      owner.submitting = false;
      if (owner.active) setBusy(false);
    }
  }

  const isForgot = mode === "forgot_password";
  const statusStyles =
    status.tone === "error"
      ? "rounded-lg border border-[#F3C6C3] bg-[#FEF3F2] px-3 py-2.5 text-sm font-medium text-[#912018]"
      : status.tone === "success"
        ? "rounded-lg border border-[#BCE3CC] bg-[#ECFDF3] px-3 py-2.5 text-sm font-medium text-[#065F46]"
        : status.tone === "info"
          ? "rounded-lg border border-[#D3DBE7] bg-[#F4F6FA] px-3 py-2.5 text-sm font-medium text-[#1F3864]"
          : "text-sm text-[#1F3864]";

  const recoveryButtonLabel = busy
    ? "Sending reset link…"
    : cooldownSeconds > 0
      ? `Resend link in ${cooldownSeconds}s`
      : recoverySent
        ? "Resend reset link"
        : "Send reset link";

  return (
    <main className="min-h-screen bg-[#F7F9FC] px-4 py-8 text-[#161B33] sm:py-12">
      <section className="mx-auto w-full max-w-md rounded-xl border border-[#D3DBE7] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center text-lg font-bold tracking-tight text-[#1F3864] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864]"
          >
            Folio
          </Link>
          <span className="rounded-full border border-[#D3DBE7] bg-[#F4F6FA] px-2.5 py-0.5 text-xs font-medium text-[#1F3864]">
            Private beta
          </span>
        </div>

        <p className="mt-2 rounded-lg border border-[#D3DBE7] bg-[#F4F6FA] px-3 py-2 text-xs font-medium text-[#1F3864]">
          {PRIVATE_BETA_NOTICE}
        </p>

        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#1F3864]">
          {isForgot ? "Reset your password" : "Sign in to Folio"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#4A5568]">
          {isForgot
            ? "Enter your invited beta email and we will send a link to choose a new password."
            : "Sign in with your invited beta email for live AI tutoring and cross-device sync. Offline study does not require sign-in."}
        </p>

        {!isForgot ? (
          <form noValidate aria-busy={busy} className="mt-6 space-y-4" onSubmit={handleSignIn}>
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-sm font-medium leading-none text-[#161B33]"
              >
                Email
              </label>
              <input
                ref={emailRef}
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                disabled={busy}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                  if (status.tone === "error") setStatus({ tone: "idle", message: "" });
                }}
                aria-invalid={emailError ? true : undefined}
                aria-describedby={emailError ? "email-error" : undefined}
                className={[
                  "flex h-11 w-full rounded-md border bg-white px-3 py-2 text-base text-[#161B33] shadow-sm transition-colors placeholder:text-[#6B768B] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                  emailError
                    ? "border-[#B42318] focus-visible:ring-2 focus-visible:ring-[#B42318]"
                    : "border-[#C5D0E0] focus-visible:ring-2 focus-visible:ring-[#1F3864]",
                ].join(" ")}
              />
              {emailError && (
                <p id="email-error" className="text-sm font-medium text-[#B42318]">
                  {emailError}
                </p>
              )}
            </div>

            <PasswordField
              id="password"
              name="password"
              label="Password"
              value={password}
              onChange={(value) => {
                setPassword(value);
                if (passwordError) setPasswordError(null);
                if (status.tone === "error") setStatus({ tone: "idle", message: "" });
              }}
              autoComplete="current-password"
              visible={showPassword}
              onToggleVisible={() => setShowPassword((prev) => !prev)}
              error={passwordError}
              disabled={busy}
              inputRef={passwordRef}
              labelAction={
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => switchMode("forgot_password")}
                  className="-my-2 inline-flex min-h-[44px] items-center px-1 text-sm font-medium text-[#1371BE] hover:text-[#1F3864] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864] disabled:pointer-events-none disabled:opacity-50"
                >
                  Forgot password?
                </button>
              }
            />

            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className="inline-flex h-11 min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#1F3864] px-4 text-base font-medium text-white shadow-sm transition-colors hover:bg-[#16294B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy && <AuthSpinner />}
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        ) : (
          <form noValidate aria-busy={busy} className="mt-6 space-y-4" onSubmit={handleRecovery}>
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-sm font-medium leading-none text-[#161B33]"
              >
                Email
              </label>
              <input
                ref={emailRef}
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                disabled={busy}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                  if (status.tone === "error") setStatus({ tone: "idle", message: "" });
                }}
                aria-invalid={emailError ? true : undefined}
                aria-describedby={emailError ? "email-error" : undefined}
                className={[
                  "flex h-11 w-full rounded-md border bg-white px-3 py-2 text-base text-[#161B33] shadow-sm transition-colors placeholder:text-[#6B768B] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                  emailError
                    ? "border-[#B42318] focus-visible:ring-2 focus-visible:ring-[#B42318]"
                    : "border-[#C5D0E0] focus-visible:ring-2 focus-visible:ring-[#1F3864]",
                ].join(" ")}
              />
              {emailError && (
                <p id="email-error" className="text-sm font-medium text-[#B42318]">
                  {emailError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={busy || cooldownSeconds > 0}
              aria-busy={busy}
              className="inline-flex h-11 min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#1F3864] px-4 text-base font-medium text-white shadow-sm transition-colors hover:bg-[#16294B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy && <AuthSpinner />}
              {recoveryButtonLabel}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => switchMode("sign_in")}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-[#D3DBE7] bg-white px-4 text-sm font-medium text-[#1F3864] transition-colors hover:bg-[#F4F6FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864] disabled:pointer-events-none disabled:opacity-50"
            >
              Back to sign in
            </button>
          </form>
        )}

        <p
          ref={statusRef}
          role="status"
          aria-live="polite"
          tabIndex={-1}
          className={`mt-4 min-h-[1.25rem] break-words focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864] ${statusStyles}`}
        >
          {status.message}
        </p>

        <div className="mt-5 border-t border-[#E6ECF5] pt-4">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center text-sm font-medium text-[#1371BE] hover:text-[#1F3864] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864]"
          >
            Continue to study workspace
          </Link>
        </div>
      </section>
    </main>
  );
}
