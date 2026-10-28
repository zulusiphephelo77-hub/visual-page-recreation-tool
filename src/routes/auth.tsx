import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2, ChevronRight, User } from "lucide-react";
import { AuthShell } from "@/components/access/auth-shell";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — SmartMed" },
      { name: "description", content: "Choose patient or healthcare facility sign-in for the SmartMed prototype." },
      { property: "og:title", content: "Sign in — SmartMed" },
      { property: "og:description", content: "Patient and facility staff sign-in for the SmartMed prototype." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthChooser,
});

function AuthChooser() {
  return (
    <AuthShell title="Who are you?" subtitle="Pick how you want to sign in.">
      <div className="space-y-3">
        <Link to="/login/patient" className="flex items-center gap-3 rounded-xl border p-4 hover:bg-accent">
          <User className="text-primary" /> <span className="flex-1 font-semibold">I am a Patient</span> <ChevronRight size={18} />
        </Link>
        <Link to="/login/facility" className="flex items-center gap-3 rounded-xl border p-4 hover:bg-accent">
          <Building2 className="text-primary" /> <span className="flex-1 font-semibold">I am Healthcare Facility Staff</span> <ChevronRight size={18} />
        </Link>
      </div>
    </AuthShell>
  );
}
