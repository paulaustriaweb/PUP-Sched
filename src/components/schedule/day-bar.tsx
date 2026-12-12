"use client";

import { cn } from "@/lib/utils";
import { fmtRange, fmtTime, fromMinutes, toMinutes } from "@/lib/time";
import type { Occupancy } from "@/types/domain";

type Segment = Occupancy["kind"] | "free";

/** One look per segment type, shared by the bar and its legend. */
// `fit` shows the label only when the block is wide enough for the whole word (container query).
const SEGMENT: Record<Segment, { label: string; legend: string; className: string; fit: string }> = {
  free: { label: "Free", legend: "Free", className: "bg-vacant-bg text-vacant", fit: "@min-[2.25rem]:block" },
  class: { label: "Class", legend: "Regular class", className: "bg-class text-white", fit: "@min-[2.5rem]:block" },
  reservation: { label: "Reserved", legend: "Reserved by faculty", className: "bg-reserved text-white", fit: "@min-[3.75rem]:block" },
  pending: {
    label: "Pending",
    legend: "Request waiting for approval",
    className: "bg-pending-bg text-pending border border-dashed border-pending",
    fit: "@min-[3.5rem]:block",
  },
  released: {
    label: "Cancelled – free",
    legend: "Class cancelled today (room is free)",
    className: "bg-released-bg text-released border border-dashed border-released",
    fit: "@min-[6.5rem]:block",
  },
  block: { label: "Closed", legend: "Closed (holiday, maintenance or event)", className: "bg-blocked-bg bg-stripes text-blocked", fit: "@min-[3rem]:block" },
};

function freeGaps(occupancies: Occupancy[], dayStart: string, dayEnd: string) {
  const busy = occupancies
    .map((o) => [toMinutes(o.start), toMinutes(o.end)] as const)
    .sort((x, y) => x[0] - y[0]);
  const gaps: [number, number][] = [];
  let cursor = toMinutes(dayStart);
  for (const [s, e] of busy) {
    if (s > cursor) gaps.push([cursor, s]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < toMinutes(dayEnd)) gaps.push([cursor, toMinutes(dayEnd)]);
  return gaps.map(([s, e]) => ({ start: fromMinutes(s), end: fromMinutes(e) }));
}

/** Horizontal timeline of one room's day, labeled in plain words. */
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

  // Compact bars (room cards) stay slim; full bars get text labels.
  const labeled = showHours;
  const segments = [
    ...freeGaps(occupancies, dayStart, dayEnd).map((g) => ({
      key: `free-${g.start}`,
      kind: "free" as Segment,
      start: g.start,
      end: g.end,
      tip: `Free · ${fmtRange(g.start, g.end)}`,
    })),
    ...occupancies.map((o) => ({
      key: `${o.kind}-${o.refId}-${o.start}`,
      kind: o.kind as Segment,
      start: o.start,
      end: o.end,
      tip: `${SEGMENT[o.kind].legend}: ${o.title} · ${fmtRange(o.start, o.end)}`,
    })),
  ];

  return (
    <div className={cn("w-full", className)}>
      <div className={cn("relative overflow-hidden rounded-md ring-1 ring-border", labeled ? "h-7" : "h-5")}>
        {segments.map((seg) => {
          return (
            <div
              key={seg.key}
              className={cn(
                "@container absolute inset-y-0 flex items-center overflow-hidden shadow-[inset_-1.5px_0_0_var(--color-card)]",
                SEGMENT[seg.kind].className,
              )}
              style={{ left: pct(seg.start), width: width(seg.start, seg.end) }}
              title={seg.tip}
            >
              {labeled && (
                <span className={cn("hidden px-1.5 text-[11px] leading-none font-medium whitespace-nowrap", SEGMENT[seg.kind].fit)}>
                  {SEGMENT[seg.kind].label}
                </span>
              )}
            </div>
          );
        })}
        {selection && toMinutes(selection.end) > toMinutes(selection.start) && (
          <div
            className={cn(
              "absolute inset-y-0 rounded-[3px] ring-[2.5px] ring-inset",
              selection.ok ? "ring-foreground" : "ring-destructive",
            )}
            style={{ left: pct(selection.start), width: width(selection.start, selection.end) }}
            title={`Your selected time · ${fmtRange(selection.start, selection.end)}`}
          />
        )}
        {nowTime && toMinutes(nowTime) > a && toMinutes(nowTime) < a + span && (
          <div className="absolute inset-y-0 w-0.5 bg-gold" style={{ left: pct(nowTime) }} title={`Now · ${fmtTime(nowTime)}`} />
        )}
      </div>
      {showHours && (
        <div className="relative mt-1 h-3 text-[10px] text-muted-foreground tabular">
          {hours.map((m) => (
            <span key={m} className="absolute -translate-x-1/2" style={{ left: `${((m - a) / span) * 100}%` }}>
              {fmtTime(`${String(Math.floor(m / 60)).padStart(2, "0")}:00`).replace(":00 ", "")}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Explains every mark that can appear on a DayBar. */
export function DayBarLegend({
  kinds = ["free", "class", "reservation", "pending", "released", "block"],
  selection = false,
  now = false,
  className,
}: {
  kinds?: Segment[];
  selection?: boolean;
  now?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground", className)}>
      {kinds.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className={cn("inline-block h-3.5 w-5 rounded-[3px]", SEGMENT[k].className)} aria-hidden />
          {SEGMENT[k].legend}
        </span>
      ))}
      {selection && (
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-5 rounded-[3px] ring-2 ring-foreground ring-inset" aria-hidden />
          Your selected time
        </span>
      )}
      {now && (
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-0.5 bg-gold" aria-hidden />
          Now
        </span>
      )}
    </div>
  );
}
