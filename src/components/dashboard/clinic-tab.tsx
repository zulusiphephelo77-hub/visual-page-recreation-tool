import { useState } from "react";
import { Clock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createSchedule, deleteSchedule } from "@/lib/dashboard.functions";
import { Field, Panel, useNames, when, type Data, type Run } from "./shared";

type Stop = { stopName: string; arrivesAt: string; departsAt: string };

export function ClinicTab({ data, run }: { data: Data; run: Run }) {
  const names = useNames(data);
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [notes, setNotes] = useState("");
  const [stops, setStops] = useState<Stop[]>([{ stopName: "", arrivesAt: "", departsAt: "" }]);

  const setStop = (i: number, patch: Partial<Stop>) =>
    setStops(stops.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  const submit = () =>
    run(
      () => createSchedule({ data: { title, startsAt, notes, stops } }),
      "Mobile clinic outing scheduled",
    ).then(() => {
      setTitle("");
      setStartsAt("");
      setNotes("");
      setStops([{ stopName: "", arrivesAt: "", departsAt: "" }]);
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
      <Panel title="Plan a mobile clinic outing" hint="Add each stop with its arrival and departure time.">
        <div className="space-y-4">
          <Field label="Outing name">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Mobile clinic - KwaDabeka circuit" />
          </Field>
          <Field label="Starts">
            <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </Field>
          <Field label="Notes (optional)">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What to bring, who is going…" />
          </Field>

          <div className="space-y-3">
            <span className="text-sm font-medium text-muted-foreground">Stops</span>
            {stops.map((s, i) => (
              <div key={i} className="space-y-2 rounded-lg border bg-muted/40 p-3">
                <Input
                  value={s.stopName}
                  onChange={(e) => setStop(i, { stopName: e.target.value })}
                  placeholder={`Stop ${i + 1} name`}
                />
                <div className="flex items-center gap-2">
                  <Input type="time" value={s.arrivesAt} onChange={(e) => setStop(i, { arrivesAt: e.target.value })} />
                  <span className="text-xs text-muted-foreground">to</span>
                  <Input type="time" value={s.departsAt} onChange={(e) => setStop(i, { departsAt: e.target.value })} />
                  {stops.length > 1 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setStops(stops.filter((_, idx) => idx !== i))}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => setStops([...stops, { stopName: "", arrivesAt: "", departsAt: "" }])}>
              <Plus />
              Add stop
            </Button>
          </div>

          <Button className="w-full" onClick={submit} disabled={!title.trim() || !startsAt}>
            Save schedule
          </Button>
        </div>
      </Panel>

      <Panel title="Scheduled outings" hint="Times are shown in your own time zone.">
        <div className="space-y-4">
          {data.schedules.map((s) => {
            const itsStops = data.stops.filter((st) => st.schedule_id === s.id);
            return (
              <div key={s.id} className="rounded-lg border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="font-semibold">{s.title}</h4>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Clock size={14} />
                      {when(s.starts_at)}
                    </p>
                    {s.notes && <p className="mt-2 text-sm text-muted-foreground">{s.notes}</p>}
                  </div>
                  {data.me.isStaff && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => run(() => deleteSchedule({ data: { scheduleId: s.id } }), "Outing removed")}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
                {itsStops.length > 0 && (
                  <ol className="mt-3 space-y-2 border-t pt-3 text-sm">
                    {itsStops.map((st) => (
                      <li key={st.id} className="flex flex-wrap items-center gap-2">
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-accent text-xs font-bold text-primary">
                          {st.sort_order}
                        </span>
                        <span className="font-medium">{st.stop_name || names.location(st.location_id)}</span>
                        <span className="text-muted-foreground">
                          {st.arrives_at ?? "?"} – {st.departs_at ?? "?"}
                        </span>
                        {st.notes && <span className="text-xs text-muted-foreground">({st.notes})</span>}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            );
          })}
          {data.schedules.length === 0 && (
            <p className="py-8 text-center text-muted-foreground">No outings scheduled yet.</p>
          )}
        </div>
      </Panel>
    </div>
  );
}
