import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Activity, LoaderCircle, Mail, Pill, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Smart Medicine Distribution System" },
      { name: "description", content: "Sign in or create an account to use the live stock dashboard." },
      { property: "og:title", content: "Sign in — Smart Medicine Distribution System" },
      { property: "og:description", content: "Sign in to see live stock, alerts and delivery records." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Anyone arriving here already signed in goes straight to the dashboard.
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) void navigate({ to: "/dashboard", replace: true });
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: fullName },
          },
        });
        if (error) {
          toast.error(error.message);
        } else if (!data.session) {
          setNotice("Check your email and confirm your account, then sign in here.");
        } else {
          await navigate({ to: "/dashboard", replace: true });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) toast.error(error.message);
        else await navigate({ to: "/dashboard", replace: true });
      }
    } finally {
      setBusy(false);
    }
  }

  async function withGoogle() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        toast.error(result.error.message);
        return;
      }
      if (result.redirected) return;
      await navigate({ to: "/dashboard", replace: true });
    } finally {
      setBusy(false);
    }
  }

  async function forgotPassword() {
    if (!email) {
      toast.error("Type your email address first");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) toast.error(error.message);
    else toast.success("Check your email for the reset link");
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto grid min-h-screen max-w-5xl items-center gap-10 px-4 py-10 lg:grid-cols-2 lg:py-16">
        <div className="hidden lg:block">
          <a href="/" className="inline-flex items-center gap-2 font-bold text-foreground">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Pill size={18} />
            </span>
            SmartMed
          </a>
          <h1 className="mt-8 text-4xl font-extrabold tracking-tight text-foreground">
            One shared view of every clinic's stock
          </h1>
          <p className="mt-4 text-muted-foreground">
            Sign in to update stock levels, request restocks and transfers, log patient medicine
            requests, and plan the mobile clinic route.
          </p>
          <ul className="mt-8 space-y-3 text-sm">
            {[
              "Low-stock and out-of-stock alerts appear as soon as a level drops",
              "Transfer requests between clinics and the warehouse",
              "Every delivery and order is written to the history",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2 rounded-lg border bg-card p-3">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-primary" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Activity size={16} />
            {mode === "signin" ? "Welcome back" : "Create your account"}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm font-medium">
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setNotice(null);
                }}
                className={`rounded-md px-3 py-2 transition ${
                  mode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                }`}
              >
                {m === "signin" ? "Sign in" : "Sign up"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode === "signup" && (
              <div className="space-y-2">
                <Label htmlFor="fullName">Full name</Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Siphephelo Zulu"
                  autoComplete="name"
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
              />
            </div>

            {notice && (
              <p className="rounded-lg border border-success/40 bg-success/10 p-3 text-sm text-success">
                {notice}
              </p>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={busy}>
              {busy && <LoaderCircle className="animate-spin" />}
              {mode === "signin" ? "Sign in" : "Create account"}
            </Button>

            {mode === "signin" && (
              <button
                type="button"
                onClick={forgotPassword}
                className="w-full text-center text-sm text-muted-foreground hover:text-foreground"
              >
                Forgot your password?
              </button>
            )}
          </form>

          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>

          <Button variant="outline" className="w-full" size="lg" onClick={withGoogle} disabled={busy}>
            <Mail />
            Continue with Google
          </Button>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            This prototype holds fictional demonstration data only.{" "}
            <a href="/" className="underline hover:text-foreground">
              Back to the project page
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
