import { useEffect, useState } from "react";
import { Save, Stethoscope, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { Panel, when, type Data, type Run } from "./shared";

const PHARMACIST_QUESTIONS = [
  "How do you record stock levels?",
  "How often do you run out of medicine?",
  "How do you request restocks?",
  "How long do deliveries take?",
];

const WAREHOUSE_QUESTIONS = [
  "How do you receive clinic orders?",
  "How are deliveries planned?",
  "What storage challenges do you face?",
  "How is expired stock handled?",
];

export function NotesTab({ data, run }: { data: Data; run: Run }) {
  const note = data.fieldNotes;
  const [purpose, setPurpose] = useState("");
  const [interviewNotes, setInterviewNotes] = useState("");
  const [findings, setFindings] = useState("");

  useEffect(() => {
    if (note) {
      setPurpose(note.purpose);
      setInterviewNotes(note.interview_notes);
      setFindings(note.findings);
    }
  }, [note?.id]);

  const save = () => {
    if (!note) return;
    run(async () => {
      const { error } = await supabase
        .from("field_visit_notes")
        .update({
          purpose,
          interview_notes: interviewNotes,
          findings,
          updated_by: data.me.userId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", note.id);
      if (error) throw new Error(error.message);
    }, "Field visit notes saved");
  };

  if (!note) return <Panel title="Field visit notes">No field visit record yet.</Panel>;

  return (
    <div className="space-y-6">
      <Panel title="Purpose of the visits">
        <Textarea rows={3} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
      </Panel>

      <div className="grid gap-6 sm:grid-cols-2">
        <Panel title="Pharmacists & clinic managers">
          <ul className="space-y-2 text-sm text-muted-foreground">
            {PHARMACIST_QUESTIONS.map((q) => (
              <li key={q} className="flex gap-2">
                <Stethoscope size={14} className="mt-0.5 shrink-0 text-primary" />
                {q}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Warehouse staff">
          <ul className="space-y-2 text-sm text-muted-foreground">
            {WAREHOUSE_QUESTIONS.map((q) => (
              <li key={q} className="flex gap-2">
                <Warehouse size={14} className="mt-0.5 shrink-0 text-primary" />
                {q}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Interview notes" hint="Written by whoever is signed in — everyone sees the same text.">
        <Textarea rows={9} value={interviewNotes} onChange={(e) => setInterviewNotes(e.target.value)} placeholder="Write what each interviewee said…" />
      </Panel>

      <Panel title="Findings & recommendations">
        <Textarea rows={9} value={findings} onChange={(e) => setFindings(e.target.value)} placeholder="Summarise findings from the actual interviews…" />
      </Panel>

      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={save}>
          <Save />
          Save notes
        </Button>
        <p className="text-xs text-muted-foreground">Last saved {when(note.updated_at)}</p>
      </div>
    </div>
  );
}
