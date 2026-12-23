import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { tutorRequest } from "@/lib/exam-tutor.functions";
import { getFolioAuthUser, setFolioAuthSession, subscribeFolioAuthUser, type FolioAuthUser } from "@/lib/folio-auth-state";
import { createFolioGatewayCooldown, type GuardStatus } from "@/lib/folio-gateway-cooldown";

type FolioHostUser = FolioAuthUser & { isOwner: boolean; allowed: boolean };
export type FolioHostBridge = {
  getUser: () => FolioHostUser | null;
  getAiStatus: () => GuardStatus;
  pullSync: () => Promise<{ ok: boolean; code?: string; records: Array<{ record_key: string; kind: string; payload: string; updated_at: string }> }>;
  pushRecord: (entry: { recordKey: string; kind: "catalog" | "workspace" | "draft" | "document" | "pack" | "attempt" | "grade" | "flags"; payload: string; fileName?: string; fileSize?: number }) => Promise<{ ok: boolean; code?: string; error?: string }>;
  saveIssueReport: (report: { subject_id: string; lesson_id: string; question_id: string; surface?: string; note: string; timestamp: string }) => Promise<{ ok: boolean; code?: string }>;
  signOut: () => Promise<void>;
  openChangePassword: () => void;
  openSignIn: () => void;
};

declare global {
  interface Window {
    requestFolioTutor?: (...args: Parameters<typeof tutorRequest>) => ReturnType<typeof tutorRequest>;
    folioHost?: FolioHostBridge;
  }
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Folio · Interactive exam tutor" },
      { name: "description", content: "Organize learning by subject, study from your materials, practise exam questions, and review your results." },
      { property: "og:title", content: "Folio · Interactive exam tutor" },
      { property: "og:description", content: "Organize learning by subject, study from your materials, practise exam questions, and review your results." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "index,follow" },
    ],
    links: [{ rel: "canonical", href: "https://visual-page-recreation-tool.lovable.app/" }],
  }),
  component: TutorWorkspace,
});

export function TutorWorkspace() {
  const [ready, setReady] = useState(false);
  const [authUser, setAuthUser] = useState<FolioAuthUser | null>(() => getFolioAuthUser());
  const [guardBanner, setGuardBanner] = useState<GuardStatus | null>(null);
  const userRef = useRef<FolioHostUser | null>(authUser ? { ...authUser, isOwner: false, allowed: false } : null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const cooldownRef = useRef<ReturnType<typeof createFolioGatewayCooldown> | null>(null);

  useEffect(() => {
    const unsub = subscribeFolioAuthUser(next => {
      userRef.current = next ? { ...next, isOwner: false, allowed: false } : null;
      cooldownRef.current?.setUser(next?.id || "");
      setAuthUser(next);
    });
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    const cooldown = createFolioGatewayCooldown({
      userId: userRef.current?.id || "",
      onStatusChange: next => {
        if (active) setGuardBanner(next.blocked ? next : null);
      },
    });
    cooldownRef.current = cooldown;
    const bridge = async (...args: Parameters<typeof tutorRequest>) => {
      if (!active) throw Error("This study workspace is no longer active.");
      const blocked = cooldown.blocked();
      if (blocked) {
        setGuardBanner(cooldown.status());
        return blocked;
      }
      // Local study does not need the server RPC module.
      const { tutorRequest: request } = await import("@/lib/exam-tutor.functions");
      if (!active) throw Error("This study workspace is no longer active.");
      // Another tab may have opened a cooldown during deferred import.
      const newlyBlocked = cooldown.blocked();
      if (newlyBlocked) {
        setGuardBanner(cooldown.status());
        return newlyBlocked;
      }
      const result = await request(...args);
      if (!active) throw Error("This study workspace is no longer active.");
      cooldown.observe(result);
      return result;
    };
    const host: FolioHostBridge = {
      getUser: () => (userRef.current ? { ...userRef.current } : null),
      getAiStatus: () => cooldown.status(),
      pullSync: async () => {
        if (!active || !userRef.current) return { ok: false, records: [] };
        const { pullUserRecords } = await import("@/lib/folio-beta.functions");
        return pullUserRecords();
      },
      pushRecord: async entry => {
        if (!active || !userRef.current) return { ok: false };
        const { pushUserRecord } = await import("@/lib/folio-beta.functions");
        return pushUserRecord({ data: entry });
      },
      saveIssueReport: async report => {
        if (!active || !userRef.current) return { ok: false };
        const { saveIssueReport } = await import("@/lib/folio-beta.functions");
        return saveIssueReport({ data: report });
      },
      signOut: async () => {
        const { supabase } = await import("@/integrations/supabase/client");
        await supabase.auth.signOut();
        setFolioAuthSession(null);
      },
      openChangePassword: () => {
        window.location.assign("/reset-password");
      },
      openSignIn: () => {
        window.location.assign("/auth");
      },
    };
    window.requestFolioTutor = bridge;
    window.folioHost = host;
    setReady(true);
    return () => {
      active = false;
      cooldown.dispose();
      if (cooldownRef.current === cooldown) cooldownRef.current = null;
      if (window.requestFolioTutor === bridge) delete window.requestFolioTutor;
      if (window.folioHost === host) delete window.folioHost;
    };
  }, []);

  useEffect(() => {
    if (!authUser?.id) return;
    let active = true;
    void (async () => {
      try {
        const { getBetaSessionStatus } = await import("@/lib/folio-beta.functions");
        const status = await getBetaSessionStatus();
        if (!active || userRef.current?.id !== authUser.id) return;
        userRef.current = { ...authUser, isOwner: Boolean(status.isOwner), allowed: Boolean(status.allowed) };
        const win = iframeRef.current?.contentWindow as (Window & { onFolioHostReady?: (u: FolioHostUser) => void }) | null;
        win?.onFolioHostReady?.({ ...userRef.current });
      } catch {
        /* keep local workspace usable when status endpoint is unavailable */
      }
    })();
    return () => { active = false; };
  }, [authUser]);

  useEffect(() => {
    if (!guardBanner?.until) return;
    const ms = Math.max(250, guardBanner.until - Date.now() + 50);
    const timer = window.setTimeout(() => {
      const next = cooldownRef.current?.status();
      setGuardBanner(next?.blocked ? next : null);
    }, Math.min(ms, 60000));
    return () => window.clearTimeout(timer);
  }, [guardBanner]);

  return (
    <div style={{ width: "100%", height: "100dvh", display: "flex", flexDirection: "column", background: "#FFFFFF", color: "#161B33" }}>
      {guardBanner?.blocked && (
        <div role="status" data-ai-banner={guardBanner.code || "AI_GUARD"} style={{ padding: "0.6rem 1rem", background: "#FFF6DD", color: "#5C4308", borderBottom: "1px solid #E5C97B", fontSize: "0.875rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
          <span>{guardBanner.message}</span>
          <button type="button" onClick={() => setGuardBanner(null)} style={{ background: "transparent", border: "1px solid #B26A00", borderRadius: "6px", padding: "0.2rem 0.6rem", cursor: "pointer", fontSize: "0.75rem", color: "#5C4308" }}>Dismiss</button>
        </div>
      )}
      {ready ? (
        <iframe
          ref={iframeRef}
          key={authUser?.id || "local"}
          title="Folio exam tutor workspace"
          src="/exam-tutor/index.html"
          allow="clipboard-write"
          style={{ width: "100%", flex: 1, minHeight: 0, border: 0, display: "block" }}
        />
      ) : <p role="status" style={{ padding: "1.5rem" }}>Opening your study workspace…</p>}
    </div>
  );
}
