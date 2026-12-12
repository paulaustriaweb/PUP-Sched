"use client";

import { cn } from "@/lib/utils";
import { fmtRange, fmtTime, toMinutes } from "@/lib/time";
import type { Occupancy } from "@/types/domain";
import { KIND_STYLE } from "./timetable-grid";

/** Horizontal timeline of one room's day. */
export function DayBar({
  occupancies,
  dayStart,
  dayEnd,
  selection,
  nowTime,
  showHours = false,
  className,
}: {
  occupancies: Occupancy[];
  dayStart: string;
  dayEnd: string;
  selection?: { start: string; end: string; ok: boolean };
  nowTime?: string;
  showHours?: boolean;
  className?: string;
}) {
  const a = toMinutes(dayStart);
  const span = toMinutes(dayEnd) - a;
  const pct = (t: string) => `${((toMinutes(t) - a) / span) * 100}%`;
  const width = (s: string, e: string) => `${((toMinutes(e) - toMinutes(s)) / span) * 100}%`;
  const hours: number[] = [];
  for (let m = Math.ceil(a / 60) * 60; m <= a + span; m += 120) hours.push(m);

  return (
    <div className={cn("w-full", className)}>
      <div className="relative h-5 overflow-hidden rounded-md bg-vacant-bg/60 ring-1 ring-border">
        {occupancies.map((o) => (
          <div
            key={`${o.kind}-${o.refId}-${o.start}`}
            className={cn("absolute inset-y-0 rounded-[3px] border-0", KIND_STYLE[o.kind], "border-l-0 no-underline")}
            style={{ left: pct(o.start), width: width(o.start, o.end) }}
            title={`${o.title} · ${fmtRange(o.start, o.end)}`}
          />
        ))}
        {selection && toMinutes(selection.end) > toMinutes(selection.start) && (
          <div
            className={cn(
              "absolute inset-y-0 rounded-[3px] ring-2 ring-inset",
              selection.ok ? "bg-vacant/25 ring-vacant" : "bg-destructive/20 ring-destructive",
            )}
            style={{ left: pct(selection.start), width: width(selection.start, selection.end) }}
          />
        )}
        {nowTime && toMinutes(nowTime) > a && toMinutes(nowTime) < a + span && (
          <div className="absolute inset-y-0 w-0.5 bg-primary" style={{ left: pct(nowTime) }} aria-hidden />
        )}
      </div>
      {showHours && (
        <div className="relative mt-1 h-3 text-[10px] text-muted-foreground tabular">
          {hours.map((m) => (
            <span
              key={m}
              className="absolute -translate-x-1/2"
              style={{ left: `${((m - a) / span) * 100}%` }}
            >
              {fmtTime(`${String(Math.floor(m / 60)).padStart(2, "0")}:00`).replace(":00 ", "")}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
