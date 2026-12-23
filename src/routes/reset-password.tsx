import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AuthSpinner, PasswordField } from "@/components/auth/PasswordField";
import { supabase } from "@/integrations/supabase/client";
import {
  formatPasswordUpdateError,
  MIN_PASSWORD_LENGTH,
  parseRecoveryLinkError,
  validateResetPasswords,
  type ResetPhase,
} from "@/lib/folio-auth-helpers";
import { subscribeFolioAuth } from "@/lib/folio-auth-lifecycle";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password · Folio" },
      { name: "description", content: "Set a new password for your Folio account." },
      { property: "og:title", content: "Choose a new password · Folio" },
      {
        property: "og:description",
        content: "Set a new password for your Folio account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,follow" },
    ],
    links: [{ rel: "canonical", href: "https://visual-page-recreation-tool.lovable.app/reset-password" }],
  }),
  component: ResetPasswordPage,
});

function KeyBadgeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="7.5" cy="15.5" r="5.5" />
      <path d="m21 2-9.6 9.6" />
      <path d="m15.5 7.5 3 3L22 7l-3-3" />
    </svg>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();

  const initialLinkError = useRef<ReturnType<typeof parseRecoveryLinkError> | undefined>(undefined);
  if (initialLinkError.current === undefined) {
    initialLinkError.current =
      typeof window !== "undefined"
        ? parseRecoveryLinkError(window.location.search, window.location.hash)
        : null;
  }

  const [phase, setPhase] = useState<ResetPhase>(() =>
    initialLinkError.current ? "link_error" : "checking",
  );
  const [status, setStatus] = useState<string>(() =>
    initialLinkError.current ? initialLinkError.current.message : "Checking your account session…",
  );
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formFeedback, setFormFeedback] = useState<{
    tone: "idle" | "error" | "success";
    message: string;
  }>({ tone: "idle", message: "" });
  const [busy, setBusy] = useState(false);

  const owner = useRef({
    active: false,
    userId: null as string | null,
    generation: 0,
    submitting: false,
  });
  const newPasswordRef = useRef<HTMLInputElement | null>(null);
  const confirmPasswordRef = useRef<HTMLInputElement | null>(null);
  const statusRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const current = owner.current;
    current.active = true;
    let pendingLinkError = initialLinkError.current ?? null;

    if (pendingLinkError && typeof window !== "undefined") {
      try {
        window.history.replaceState(null, "", window.location.pathname);
      } catch {
        /* ignore history restrictions in non-standard environments */
      }
    }

    const dispose = subscribeFolioAuth(
      (event, session) => {
        const id = event === "SIGNED_OUT" ? null : session?.user?.id || null;
        if (id !== current.userId) {
          current.generation++;
          current.userId = id;
          setPassword("");
          setConfirm("");
          setShowNewPassword(false);
          setShowConfirmPassword(false);
          setPasswordError(null);
          setConfirmError(null);
          setFormFeedback({ tone: "idle", message: "" });
        }
        if (id) {
          pendingLinkError = null;
          setPhase("ready");
          setStatus("");
        } else if (pendingLinkError) {
          setPhase("link_error");
          setStatus(pendingLinkError.message);
        } else {
          setPhase("missing_session");
          setStatus(
            "Open the reset link from your email to continue. If the link expired, request a new one from the sign-in page.",
          );
        }
      },
      () => {
        setPhase("unavailable");
        setStatus("Account recovery is unavailable. You can still use the study workspace.");
      },
    );

    return () => {
      current.active = false;
      current.generation++;
      current.userId = null;
      dispose();
    };
  }, []);

  function focusStatus() {
    queueMicrotask(() => {
      if (owner.current.active) {
        statusRef.current?.focus();
      }
    });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const current = owner.current;
    if (!current.active || !current.userId || current.submitting || phase !== "ready") {
      return;
    }

    const { passwordError: nextPasswordError, confirmError: nextConfirmError } =
      validateResetPasswords(password, confirm);
    setPasswordError(nextPasswordError);
    setConfirmError(nextConfirmError);

    if (nextPasswordError || nextConfirmError) {
      setFormFeedback({ tone: "idle", message: "" });
      if (nextPasswordError) {
        newPasswordRef.current?.focus();
      } else {
        confirmPasswordRef.current?.focus();
      }
      return;
    }

    const generation = current.generation;
    const userId = current.userId;
    const owns = () =>
      current.active && current.generation === generation && current.userId === userId;

    current.submitting = true;
    setBusy(true);
    setFormFeedback({ tone: "idle", message: "" });

    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!owns()) return;
      if (sessionError || data.session?.user.id !== userId) {
        current.generation++;
        current.userId = null;
        setPhase("expired_session");
        setPassword("");
        setConfirm("");
        setShowNewPassword(false);
        setShowConfirmPassword(false);
        setPasswordError(null);
        setConfirmError(null);
        setStatus("Your account session expired. Request a new reset link or sign in again.");
        focusStatus();
        return;
      }

      const { error } = await supabase.auth.updateUser({ password });
      if (!owns()) return;
      if (error) {
        const formatted = formatPasswordUpdateError(error);
        if (formatted.expiredSession) {
          current.generation++;
          current.userId = null;
          setPhase("expired_session");
          setPassword("");
          setConfirm("");
          setShowNewPassword(false);
          setShowConfirmPassword(false);
          setStatus(formatted.message);
        } else {
          setFormFeedback({ tone: "error", message: formatted.message });
        }
        toast.error(formatted.message);
        focusStatus();
        return;
      }

      toast.success("Your password has been updated");
      setFormFeedback({ tone: "success", message: "Your password has been updated." });
      await navigate({ to: "/", replace: true });
    } catch {
      if (owns()) {
        const message = "Password update unavailable. Please retry or request a new reset link.";
        setFormFeedback({ tone: "error", message });
        toast.error(message);
        focusStatus();
      }
    } finally {
      current.submitting = false;
      if (current.active) setBusy(false);
    }
  }

  const ready = phase === "ready";
  const showRequestNewLink =
    phase === "missing_session" || phase === "expired_session" || phase === "link_error";

  const recoveryBoxStyle =
    phase === "link_error" || phase === "expired_session"
      ? "border-[#F3C6C3] bg-[#FEF3F2] text-[#912018]"
      : "border-[#D3DBE7] bg-[#F4F6FA] text-[#1F3864]";

  const formFeedbackStyle =
    formFeedback.tone === "error"
      ? "rounded-lg border border-[#F3C6C3] bg-[#FEF3F2] px-3 py-2.5 text-sm font-medium text-[#912018]"
      : formFeedback.tone === "success"
        ? "rounded-lg border border-[#BCE3CC] bg-[#ECFDF3] px-3 py-2.5 text-sm font-medium text-[#065F46]"
        : "text-sm text-[#1F3864]";

  return (
    <main className="min-h-screen bg-[#F7F9FC] px-4 py-8 text-[#161B33] sm:py-12">
      <section className="mx-auto w-full max-w-md rounded-xl border border-[#D3DBE7] bg-white p-6 shadow-sm sm:p-8">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center text-lg font-bold tracking-tight text-[#1F3864] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864]"
        >
          Folio
        </Link>

        <div className="mt-2 flex items-center gap-2 text-[#1F3864]">
          <KeyBadgeIcon />
          <h1 className="text-2xl font-semibold tracking-tight text-[#1F3864]">
            Choose a new password
          </h1>
        </div>

        {!ready ? (
          <div className="mt-5 space-y-4">
            <p
              ref={statusRef}
              role="status"
              aria-live="polite"
              tabIndex={-1}
              className={`min-h-[7.5rem] rounded-lg border px-3.5 py-3 text-sm leading-relaxed break-words focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864] ${recoveryBoxStyle}`}
            >
              {status}
            </p>
            <div className="min-h-[44px]">
              {showRequestNewLink && (
                <Link
                  to="/auth"
                  search={{ mode: "forgot" }}
                  className="inline-flex h-11 min-h-[44px] w-full items-center justify-center rounded-md bg-[#1F3864] px-4 text-base font-medium text-white transition-colors hover:bg-[#16294B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864]"
                >
                  Request a new reset link
                </Link>
              )}
            </div>
          </div>
        ) : (
          <form noValidate aria-busy={busy} onSubmit={submit} className="mt-6 space-y-4">
            <PasswordField
              id="new"
              name="new-password"
              label="New password"
              value={password}
              onChange={(value) => {
                setPassword(value);
                if (passwordError) setPasswordError(null);
                if (confirmError && confirm && value === confirm) setConfirmError(null);
                if (formFeedback.tone === "error") {
                  setFormFeedback({ tone: "idle", message: "" });
                }
              }}
              autoComplete="new-password"
              visible={showNewPassword}
              onToggleVisible={() => setShowNewPassword((prev) => !prev)}
              showLabel="Show new password"
              hideLabel="Hide new password"
              hint={`Use at least ${MIN_PASSWORD_LENGTH} characters.`}
              error={passwordError}
              disabled={busy}
              inputRef={newPasswordRef}
            />

            <PasswordField
              id="confirm"
              name="confirm-password"
              label="Confirm new password"
              value={confirm}
              onChange={(value) => {
                setConfirm(value);
                if (confirmError) setConfirmError(null);
                if (formFeedback.tone === "error") {
                  setFormFeedback({ tone: "idle", message: "" });
                }
              }}
              autoComplete="new-password"
              visible={showConfirmPassword}
              onToggleVisible={() => setShowConfirmPassword((prev) => !prev)}
              showLabel="Show confirm password"
              hideLabel="Hide confirm password"
              error={confirmError}
              disabled={busy}
              inputRef={confirmPasswordRef}
            />

            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className="inline-flex h-11 min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#1F3864] px-4 text-base font-medium text-white shadow-sm transition-colors hover:bg-[#16294B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy && <AuthSpinner />}
              {busy ? "Saving new password…" : "Save new password"}
            </button>

            <p
              ref={statusRef}
              role="status"
              aria-live="polite"
              tabIndex={-1}
              className={`min-h-[1.25rem] break-words focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864] ${formFeedbackStyle}`}
            >
              {formFeedback.message}
            </p>
          </form>
        )}

        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E6ECF5] pt-4 text-sm">
          <Link
            to="/auth"
            className="inline-flex min-h-[44px] items-center font-medium text-[#1371BE] hover:text-[#1F3864] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864]"
          >
            Return to sign in
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center font-medium text-[#1371BE] hover:text-[#1F3864] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864]"
          >
            Continue studying
          </Link>
        </div>
      </section>
    </main>
  );
}
