import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { KeyRound, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { subscribeFolioAuth } from "@/lib/folio-auth-lifecycle";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — Folio" },
      { name: "description", content: "Set a new password for your Folio account." },
      { property: "og:title", content: "Choose a new password — Folio" },
      { property: "og:description", content: "Set a new password for your Folio account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const [status,setStatus]=useState("Checking your account session…");
  const owner=useRef({active:false,userId:null as string|null,generation:0,submitting:false});

  useEffect(()=>{
    const current=owner.current;
    current.active=true;
    const dispose=subscribeFolioAuth((event,session)=>{
      const id=event==="SIGNED_OUT"?null:session?.user?.id||null;
      if(id!==current.userId){
        current.generation++;
        current.userId=id;
        setPassword("");
        setConfirm("");
      }
      setReady(Boolean(id));
      setStatus(id?"":"Open the reset link from your email to continue. If the link expired, request a new one from the sign-in page.");
    },()=>{
      setReady(false);
      setStatus("Account recovery is unavailable. You can still use the study workspace.");
    });
    return ()=>{
      current.active=false;
      current.generation++;
      current.userId=null;
      dispose();
    };
  },[]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const current=owner.current;
    if(!current.active || !current.userId || current.submitting || !ready)return;
    const generation=current.generation,userId=current.userId;
    const owns=()=>current.active && current.generation===generation && current.userId===userId;
    if (password.length < 6) {
      toast.error("Use at least 6 characters");
      return;
    }
    if (password !== confirm) {
      toast.error("The two passwords do not match");
      return;
    }
    current.submitting=true;
    setBusy(true);
    try {
      const {data,error:sessionError}=await supabase.auth.getSession();
      if(!owns())return;
      if(sessionError || data.session?.user.id!==userId){
        current.generation++;
        current.userId=null;
        setReady(false);
        setPassword("");
        setConfirm("");
        setStatus("Your account session expired. Request a new reset link or sign in again.");
        return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if(!owns())return;
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Your password has been updated");
      await navigate({ to: "/", replace: true });
    } catch {
      if(owns())toast.error("Password update unavailable. Please retry or request a new reset link.");
    } finally {
      current.submitting=false;
      if(current.active)setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
        <div className="rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
          <Link to="/" className="mb-3 inline-block font-bold text-[#1F3864]">Folio</Link>
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <KeyRound size={16} />
            Choose a new password
          </div>

          {!ready ? (
            <p role="status" className="mt-4 text-sm text-muted-foreground">{status}</p>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new">New password</Label>
                <Input
                  id="new"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm">Confirm new password</Label>
                <Input
                  id="confirm"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              <Button type="submit" className="w-full" size="lg" disabled={busy}>
                {busy && <LoaderCircle className="animate-spin" />}
                Save new password
              </Button>
            </form>
          )}
          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            <Link to="/auth" className="text-primary underline">Return to sign in</Link>
            <Link to="/" className="text-primary underline">Continue studying</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
