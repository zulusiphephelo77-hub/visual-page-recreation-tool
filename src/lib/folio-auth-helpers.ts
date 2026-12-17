export const PRIVATE_BETA_NOTICE = "Folio is currently in private beta (invite only).";
export const RESEND_COOLDOWN_SECONDS = 60;
export const MIN_PASSWORD_LENGTH = 8;

export type AuthMode = "sign_in" | "forgot_password";
export type ResetPhase =
  "checking" | "ready" | "missing_session" | "expired_session" | "link_error" | "unavailable";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmailField(value: string): string | null {
  const clean = value.trim();
  if (!clean) return "Enter your email address.";
  if (clean.length > 254 || !EMAIL_PATTERN.test(clean)) {
    return "Enter a valid email address.";
  }
  return null;
}

export function validateSignInPasswordField(value: string): string | null {
  if (!value) return "Enter your password.";
  return null;
}

export function validateResetPasswords(
  password: string,
  confirm: string,
): { passwordError: string | null; confirmError: string | null } {
  let passwordError: string | null = null;
  let confirmError: string | null = null;

  if (!password) {
    passwordError = "Enter a new password.";
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    passwordError = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  } else if (password.length > 1024) {
    passwordError = "Password is too long.";
  }

  if (!confirm) {
    confirmError = "Confirm your new password.";
  } else if (password && password !== confirm) {
    confirmError = "The two passwords do not match.";
  }

  return { passwordError, confirmError };
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/**
 * Validate a post-login redirect target, permitting only safe same-origin
 * relative paths and preventing open redirects or auth-route redirect loops.
 */
export function resolveSafeRedirect(raw: string | null | undefined, fallback = "/"): string {
  if (typeof raw !== "string") return fallback;
  const candidate = raw.trim();
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) {
    return fallback;
  }
  if (candidate.includes("\\") || hasControlChar(candidate)) {
    return fallback;
  }
  try {
    const parsed = new URL(candidate, "https://folio.local");
    if (parsed.origin !== "https://folio.local") return fallback;
    if (!parsed.pathname.startsWith("/")) return fallback;
    if (
      parsed.pathname === "/auth" ||
      parsed.pathname.startsWith("/auth/") ||
      parsed.pathname === "/reset-password" ||
      parsed.pathname.startsWith("/reset-password/")
    ) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function readAuthPageParams(search: string): {
  mode: AuthMode;
  redirectTo: string;
} {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const rawMode = (params.get("mode") || "").trim().toLowerCase();
  const mode: AuthMode =
    rawMode === "forgot" || rawMode === "recovery" ? "forgot_password" : "sign_in";
  const redirectTo = resolveSafeRedirect(params.get("redirect") ?? params.get("next"), "/");
  return { mode, redirectTo };
}

type AuthLikeError =
  { message?: string | undefined; status?: number | undefined } | null | undefined;

export function formatSignInError(error: AuthLikeError): string {
  const msg = error?.message || "";
  if (error?.status === 429 || /rate limit|too many/i.test(msg)) {
    return "Too many sign-in attempts. Wait a moment and try again.";
  }
  if (
    (typeof error?.status === "number" && error.status >= 500) ||
    /failed to fetch|network|timeout|unavailable/i.test(msg)
  ) {
    return "Sign-in is temporarily unavailable. Saved study materials remain available.";
  }
  // Generic copy prevents email/password enumeration.
  return "Email or password is incorrect. Check your details and try again.";
}

export function formatRecoveryResult(error: AuthLikeError): {
  kind: "sent" | "cooldown" | "unavailable";
  message: string;
} {
  const msg = error?.message || "";
  if (error?.status === 429 || /rate limit|too many|once every|security purposes/i.test(msg)) {
    return {
      kind: "cooldown",
      message: "Please wait before requesting another password reset link.",
    };
  }
  if (
    (typeof error?.status === "number" && error.status >= 500) ||
    /failed to fetch|network|timeout|unavailable/i.test(msg)
  ) {
    return {
      kind: "unavailable",
      message:
        "Password recovery is temporarily unavailable. Saved study materials remain available.",
    };
  }
  // Never reveal whether an email corresponds to a registered password account.
  return {
    kind: "sent",
    message:
      "If an invited account matches that email, check your inbox for a password reset link.",
  };
}

export function parseRecoveryLinkError(
  search: string,
  hash: string,
): { kind: "expired" | "invalid"; message: string } | null {
  const searchParams = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const hashParams = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const error = hashParams.get("error") || searchParams.get("error") || "";
  const errorCode = hashParams.get("error_code") || searchParams.get("error_code") || "";
  const description =
    hashParams.get("error_description") || searchParams.get("error_description") || "";

  if (!error && !errorCode && !description) return null;

  const combined = `${error} ${errorCode} ${description}`;
  if (errorCode.toLowerCase() === "otp_expired" || /expired/i.test(combined)) {
    return {
      kind: "expired",
      message:
        "This password reset link has expired or has already been used. Request a new reset link from the sign-in page.",
    };
  }
  return {
    kind: "invalid",
    message: "This password reset link is invalid. Request a new reset link from the sign-in page.",
  };
}

export function formatPasswordUpdateError(error: AuthLikeError): {
  expiredSession: boolean;
  message: string;
} {
  const msg = error?.message || "";
  if (error?.status === 401 || /session|jwt|token|expired|not authenticated/i.test(msg)) {
    return {
      expiredSession: true,
      message: "Your account session expired. Request a new reset link or sign in again.",
    };
  }
  if (/same password|different from the old/i.test(msg)) {
    return {
      expiredSession: false,
      message: "Choose a new password that differs from your current password.",
    };
  }
  if (/weak|at least|characters/i.test(msg)) {
    return {
      expiredSession: false,
      message: `Choose a stronger password with at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }
  if (error?.status === 429 || /rate limit|too many/i.test(msg)) {
    return {
      expiredSession: false,
      message: "Too many password update attempts. Wait a moment and try again.",
    };
  }
  return {
    expiredSession: false,
    message: "Password update unavailable. Please retry or request a new reset link.",
  };
}
