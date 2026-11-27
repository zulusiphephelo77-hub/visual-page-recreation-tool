import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { tutorRequest } from "@/lib/exam-tutor.functions";

declare global {
  interface Window {
    requestFolioTutor?: typeof tutorRequest;
  }
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Folio · Interactive exam tutor" },
      { name: "description", content: "Turn learning materials into lessons, practise exam questions, and get feedback on your answers." },
      { property: "og:title", content: "Folio · Interactive exam tutor" },
    ],
  }),
  component: TutorWorkspace,
});

function TutorWorkspace() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    window.requestFolioTutor = tutorRequest;
    setReady(true);
    return () => { delete window.requestFolioTutor; };
  }, []);

  return (
    <div style={{ width: "100%", height: "100dvh", background: "#101311", color: "#f2f3e9" }}>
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

