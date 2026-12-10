import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in · Folio" },
      { name: "description", content: "Sign in to Folio for invited private beta live tutoring and cross-device sync." },
      { property: "og:title", content: "Sign in · Folio" },
      { property: "og:description", content: "Sign in to Folio for invited private beta live tutoring and cross-device sync." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignIn,
});

export function SignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function verifyInvite(targetEmail: string): Promise<boolean> {
    const { checkBetaEmail } = await import("@/lib/folio-beta.functions");
    const res = await checkBetaEmail({ data: { email: targetEmail } });
    if (!res.allowed) {
      setStatus(res.message || "Folio is currently in private beta (invite only).");
      return false;
    }
    return true;
  }

  async function signIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    setBusy(true);
    setStatus("");
    try {
      if (!(await verifyInvite(cleanEmail))) return;
      const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) {
        setStatus(error.message);
        return;
      }
      await navigate({ to: "/", replace: true });
    } catch {
      setStatus("Sign-in unavailable. Saved study materials remain available.");
    } finally {
      setBusy(false);
    }
  }

  async function recover() {
    if (busy) return;
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setStatus("Enter your email first.");
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      if (!(await verifyInvite(cleanEmail))) return;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: window.location.origin + "/reset-password",
      });
      setStatus(error ? error.message : "If an invited account exists, check your email.");
    } catch {
      setStatus("Recovery unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-white px-4 py-12 text-[#161B33]">
      <section className="mx-auto max-w-md rounded-xl border p-6">
        <Link to="/" className="font-bold text-[#1F3864]">Folio</Link>
        <p className="mt-3 rounded-md border border-[#D3DBE7] bg-[#F4F6FA] px-3 py-2 text-xs font-medium text-[#1F3864]">
          Folio is currently in private beta (invite only).
        </p>
        <h1 className="mt-4 text-2xl font-semibold text-[#1F3864]">Sign in to Folio</h1>
        <p className="mt-2 text-sm">
          Sign in with your invited beta email for live AI tutoring and cross-device sync. Offline study does not require sign-in.
        </p>
        <form className="mt-6 space-y-4" onSubmit={signIn}>
          <div className="space-y-1">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
          </div>
          <Button className="w-full" disabled={busy}>Sign in</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={recover}>Forgot password?</Button>
        </form>
        <p role="status" className="mt-3 text-sm text-[#1F3864]">{status}</p>
        <Link to="/" className="mt-4 block text-sm text-[#1371BE]">Continue to study workspace</Link>
      </section>
    </main>
  );
}
