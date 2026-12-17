import * as React from "react";

export function AuthSpinner({ className = "h-4 w-4 animate-spin" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" strokeOpacity="0.25" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

type PasswordFieldProps = {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  visible: boolean;
  onToggleVisible: () => void;
  showLabel?: string;
  hideLabel?: string;
  error?: string | null;
  hint?: string;
  disabled?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  labelAction?: React.ReactNode;
};

export function PasswordField({
  id,
  name,
  label,
  value,
  onChange,
  autoComplete,
  visible,
  onToggleVisible,
  showLabel = "Show password",
  hideLabel = "Hide password",
  error,
  hint,
  disabled = false,
  inputRef,
  labelAction,
}: PasswordFieldProps) {
  const [capsLock, setCapsLock] = React.useState(false);

  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const capsId = capsLock ? `${id}-capslock` : undefined;
  const describedBy = [hintId, capsId, errorId].filter(Boolean).join(" ") || undefined;

  function syncCapsLock(event: React.KeyboardEvent<HTMLInputElement>) {
    if (typeof event.getModifierState === "function") {
      setCapsLock(event.getModifierState("CapsLock"));
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium leading-none text-[#161B33]">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={syncCapsLock}
          onKeyUp={syncCapsLock}
          onBlur={() => setCapsLock(false)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={[
            "flex h-11 w-full rounded-md border bg-white px-3 py-2 pr-12 text-base text-[#161B33] shadow-sm transition-colors placeholder:text-[#6B768B] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            error
              ? "border-[#B42318] focus-visible:ring-2 focus-visible:ring-[#B42318]"
              : "border-[#C5D0E0] focus-visible:ring-2 focus-visible:ring-[#1F3864]",
          ].join(" ")}
        />
        <button
          type="button"
          onClick={onToggleVisible}
          disabled={disabled}
          aria-pressed={visible}
          aria-label={visible ? hideLabel : showLabel}
          className="absolute inset-y-0 right-0 flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-r-md text-[#4A5568] transition-colors hover:text-[#1F3864] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3864] disabled:pointer-events-none disabled:opacity-50"
        >
          <EyeIcon open={visible} />
        </button>
      </div>
      {hint && (
        <p id={hintId} className="text-xs text-[#4A5568]">
          {hint}
        </p>
      )}
      {capsLock && (
        <p
          id={capsId}
          aria-live="polite"
          className="rounded-md border border-[#E5C97B] bg-[#FFF6DD] px-2.5 py-1 text-xs font-medium text-[#5C4308]"
        >
          Caps Lock is on.
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-medium text-[#B42318]">
          {error}
        </p>
      )}
    </div>
  );
}
