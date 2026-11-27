import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Info, Pill } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export function PrototypeBanner() {
  return (
    <div className="border-b bg-primary/10 text-primary">
      <p className="mx-auto flex max-w-6xl items-center justify-center gap-2 px-4 py-2 text-center text-sm font-semibold">
        <Info size={16} className="shrink-0" /> Prototype with fictional data, not real health records
      </p>
    </div>
  );
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-hero">
      <PrototypeBanner />
      <div className="mx-auto flex max-w-md flex-col px-4 py-10">
        <Link to="/smartmed" className="mb-6 flex items-center gap-2 self-center font-bold text-foreground">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Pill size={18} />
          </span>
          SmartMed
        </Link>
        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-foreground">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

export async function finishSignIn(tokenHash: string) {
  await supabase.auth.signOut();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (error) throw new Error("Could not start your session. Please try again.");
}

