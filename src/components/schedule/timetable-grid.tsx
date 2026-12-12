"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { CLASS_DAYS, DAY_SHORT, fmtTime, fromMinutes, toMinutes } from "@/lib/time";
import type { Occupancy } from "@/types/domain";

export interface GridEvent {
  id: string;
  day: number;
  start: string;
  end: string;
  title: string;
  subtitle?: string;
  meta?: string;
  kind: Occupancy["kind"];
  href?: string;
}

export const KIND_STYLE: Record<Occupancy["kind"], string> = {
  class: "bg-class-bg text-class border-l-4 border-class",
  reservation: "bg-reserved-bg text-reserved border-l-4 border-reserved",
  pending: "bg-pending-bg/70 text-pending border border-dashed border-pending",
  block: "bg-blocked-bg bg-stripes text-blocked border-l-4 border-blocked",
  released: "bg-released-bg/70 text-released border border-dashed border-released line-through decoration-1",
};

// Height of 30 minutes comes from the --slot CSS variable (26px on screen, smaller when printed).

export function TimetableGrid({
  events,
  dayStart = "07:00",
  dayEnd = "21:00",
  dates,
  today,
  nowTime,
}: {
  events: GridEvent[];
  dayStart?: string;
  dayEnd?: string;
  /** Optional dates for the column headers, keyed by weekday (1–6). */
  dates?: Record<number, string>;
  today?: string;
  nowTime?: string;
}) {
  const startMin = toMinutes(dayStart);
  const endMin = toMinutes(dayEnd);
  const rows = (endMin - startMin) / 30;
  const slots = (n: number) => `calc(var(--slot) * ${n})`;
  const height = slots(rows);
  const y = (t: string) => (toMinutes(t) - startMin) / 30;

  return (
    <div className="timetable overflow-x-auto rounded-xl border bg-card print:overflow-visible print:rounded-none">
      <div className="grid min-w-[760px] print:min-w-0" style={{ gridTemplateColumns: "64px repeat(6, minmax(0, 1fr))" }}>
        <div className="sticky left-0 z-10 border-b bg-card" />
        {CLASS_DAYS.map((d) => {
          const isToday = dates && today && dates[d] === today;
          return (
            <div
              key={d}
              className={cn(
                "border-b border-l px-2 py-2 text-center text-sm font-medium",
                isToday && "bg-primary/5 text-primary",
              )}
            >
              {DAY_SHORT[d]}
              {dates?.[d] && (
                <span className="ml-1 text-xs font-normal text-muted-foreground tabular">{dates[d].slice(5).replace("-", "/")}</span>
              )}
            </div>
          );
        })}

        <div className="sticky left-0 z-10 bg-card" style={{ height }}>
          {Array.from({ length: rows / 2 }, (_, i) => (
            <div
              key={i}
              className="relative text-right text-[11px] text-muted-foreground tabular"
              style={{ height: slots(2) }}
            >
              <span className="absolute -top-2 right-2">{fmtTime(fromMinutes(startMin + i * 60)).replace(":00", "")}</span>
            </div>
          ))}
        </div>

        {CLASS_DAYS.map((d) => {
          const isToday = dates && today && dates[d] === today;
          return (
            <div key={d} className={cn("relative border-l", isToday && "bg-primary/[0.03]")} style={{ height }}>
              {Array.from({ length: rows }, (_, i) => (
                <div
                  key={i}
                  className={cn("border-b", i % 2 === 0 ? "border-dashed border-border/50" : "border-border/80")}
                  style={{ height: "var(--slot)" }}
                />
              ))}
              {isToday && nowTime && toMinutes(nowTime) >= startMin && toMinutes(nowTime) <= endMin && (
                <div className="absolute inset-x-0 z-20 flex items-center print:hidden" style={{ top: slots(y(nowTime)) }} aria-label="Now">
                  <span className="-ml-1 size-2 rounded-full bg-primary" />
                  <span className="h-0.5 flex-1 bg-primary" />
                </div>
              )}
              {events
                .filter((e) => e.day === d)
                .map((e) => {
                  const body = (
                    <>
                      <div className="truncate font-semibold print:whitespace-normal">{e.title}</div>
                      {e.subtitle && <div className="truncate opacity-90 print:whitespace-normal">{e.subtitle}</div>}
                      <div className="truncate opacity-75 tabular print:whitespace-normal">
                        {fmtTime(e.start)}–{fmtTime(e.end)}
                        {e.meta ? ` · ${e.meta}` : ""}
                      </div>
                    </>
                  );
                  const cls = cn(
                    "absolute inset-x-1 z-10 overflow-hidden rounded-md px-1.5 py-1 text-[11px] leading-tight shadow-xs",
                    KIND_STYLE[e.kind],
                    e.href && "transition hover:brightness-95 hover:shadow-sm",
                  );
                  const style = { top: `calc(${slots(y(e.start))} + 1px)`, height: `max(calc(${slots(y(e.end) - y(e.start))} - 2px), 18px)` };
                  return e.href ? (
                    <Link key={e.id} href={e.href} className={cls} style={style} title={`${e.title} — ${e.subtitle ?? ""}`}>
                      {body}
                    </Link>
                  ) : (
                    <div key={e.id} className={cls} style={style} title={`${e.title} — ${e.subtitle ?? ""}`}>
                      {body}
                    </div>
                  );
                })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Legend({ kinds = ["class", "reservation", "pending", "released", "block"] }: { kinds?: Occupancy["kind"][] }) {
  const label: Record<Occupancy["kind"], string> = {
    class: "Regular class",
    reservation: "Reservation",
    pending: "Pending request",
    released: "Class cancelled today (room is free)",
    block: "Holiday / maintenance / event",
  };
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {kinds.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className={cn("inline-block h-3.5 w-5 rounded-[3px] border-l-[3px]", KIND_STYLE[k])} aria-hidden />
          {label[k]}
        </span>
      ))}
    </div>
  );
}
