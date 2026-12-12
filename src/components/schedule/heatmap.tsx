"use client";

import { CLASS_DAYS, DAY_SHORT, fmtTime } from "@/lib/time";

/** Rooms in use per weekday × hour. Sequential single hue (maroon), light → dark. */
export function UsageHeatmap({ cells, total }: { cells: { day: number; hour: number; count: number }[]; total: number }) {
  const hours = Array.from(new Set(cells.map((c) => c.hour))).sort((a, b) => a - b);
  const max = Math.max(1, ...cells.map((c) => c.count));
  const color = (n: number) =>
    n === 0 ? "var(--muted)" : `color-mix(in oklch, var(--primary) ${Math.round(18 + (n / max) * 82)}%, white)`;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-separate border-spacing-[2px] text-xs">
        <thead>
          <tr>
            <th className="w-10" />
            {hours.map((h) => (
              <th key={h} className="font-normal text-muted-foreground tabular">
                {fmtTime(`${String(h).padStart(2, "0")}:00`).replace(":00 ", "")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CLASS_DAYS.map((d) => (
            <tr key={d}>
              <th className="pr-1 text-left font-medium text-muted-foreground">{DAY_SHORT[d]}</th>
              {hours.map((h) => {
                const c = cells.find((x) => x.day === d && x.hour === h)?.count ?? 0;
                return (
                  <td
                    key={h}
                    className="h-7 rounded-[4px] text-center tabular transition hover:ring-2 hover:ring-foreground/30"
                    style={{ background: color(c), color: c / max > 0.55 ? "white" : "var(--foreground)" }}
                    title={`${DAY_SHORT[d]} ${fmtTime(`${String(h).padStart(2, "0")}:00`)}: ${c} of ${total} rooms in use`}
                  >
                    {c || ""}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <span>Fewer rooms in use</span>
        <span className="h-2 w-24 rounded-full" style={{ background: "linear-gradient(90deg, color-mix(in oklch, var(--primary) 18%, white), var(--primary))" }} />
        <span>More</span>
      </div>
    </div>
  );
}
