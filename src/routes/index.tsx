import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { tutorRequest } from "@/lib/exam-tutor.functions";

declare global {
  interface Window {
    requestFolioTutor?: (...args: Parameters<typeof tutorRequest>) => ReturnType<typeof tutorRequest>;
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
    ],
  }),
  component: TutorWorkspace,
});

export function TutorWorkspace() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active=true;
    const bridge=async (...args:Parameters<typeof tutorRequest>)=>{
      if(!active)throw Error("This study workspace is no longer active.");
      // Local study does not need the server RPC module.
      const {tutorRequest:request}=await import("@/lib/exam-tutor.functions");
      if(!active)throw Error("This study workspace is no longer active.");
      const result=await request(...args);
      if(!active)throw Error("This study workspace is no longer active.");
      return result;
    };
    window.requestFolioTutor=bridge;
    setReady(true);
    return ()=>{
      active=false;
      if(window.requestFolioTutor===bridge)delete window.requestFolioTutor;
    };
  }, []);

  return (
    <div style={{ width: "100%", height: "100dvh", background: "#FFFFFF", color: "#161B33" }}>
      {ready ? (
        <iframe
          title="Folio exam tutor workspace"
          src="/exam-tutor/index.html"
          allow="clipboard-write"
          style={{ width: "100%", height: "100%", border: 0, display: "block" }}
        />
      ) : <p role="status" style={{ padding: "1.5rem" }}>Opening your study workspace…</p>}
    </div>
  );
}

