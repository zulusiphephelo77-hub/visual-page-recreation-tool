import { Panel, MOVEMENT_LABEL, useNames, when, type Data } from "./shared";

export function HistoryTab({ data }: { data: Data }) {
  const names = useNames(data);

  return (
    <Panel
      title="Delivery and order history"
      hint="Every restock, urgent order, transfer and pack given to a patient is written here."
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-muted-foreground">
            <tr>
              {["When", "Medicine", "Facility", "Change", "Type", "Note", "By"].map((h) => (
                <th key={h} className="px-4 py-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.movements.map((m) => (
              <tr key={m.id} className="border-t">
                <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{when(m.created_at)}</td>
                <td className="px-4 py-3 font-medium">{names.medicine(m.medicine_id)}</td>
                <td className="px-4 py-3 text-muted-foreground">{names.location(m.location_id)}</td>
                <td
                  className={`px-4 py-3 font-semibold tabular-nums ${
                    m.change >= 0 ? "text-success" : "text-destructive"
                  }`}
                >
                  {m.change > 0 ? "+" : ""}
                  {m.change}
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                    {MOVEMENT_LABEL[m.kind] ?? m.kind}
                  </span>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{m.note ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{names.person(m.created_by)}</td>
              </tr>
            ))}
            {data.movements.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                  Nothing recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
