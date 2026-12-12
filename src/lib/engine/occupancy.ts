// Availability engine: what occupies each room on a date, and each room's status at a time.
// Pure functions over a Db snapshot. Precedence (highest first):
//   calendar block > regular class (unless released for that date) > approved reservation.

import type { CalendarBlock, Db, Occupancy, Room, RoomStatus, Term } from "@/types/domain";
import { toMinutes, weekdayOf } from "@/lib/time";

export function activeTerm(db: Pick<Db, "terms">): Term | undefined {
  return db.terms.find((t) => t.active) ?? db.terms[0];
}

export function isDateInTerm(term: Term | undefined, date: string): boolean {
  return !!term && date >= term.startDate && date <= term.endDate;
}

export function blocksOn(db: Pick<Db, "blocks">, date: string): CalendarBlock[] {
  return db.blocks.filter((b) => date >= b.startDate && date <= b.endDate);
}

const RANK: Record<Occupancy["kind"], number> = {
  block: 0,
  class: 1,
  reservation: 2,
  released: 3,
  pending: 4,
};

/** Kinds that actually make a room unavailable. */
export function isBlocking(o: Occupancy): boolean {
  return o.kind === "block" || o.kind === "class" || o.kind === "reservation";
}

export interface OccupancyOptions {
  includePending?: boolean;
  includeReleased?: boolean;
}

export function occupanciesOn(db: Db, date: string, opts: OccupancyOptions = {}): Occupancy[] {
  const { dayStart, dayEnd } = db.settings;
  const out: Occupancy[] = [];
  const weekday = weekdayOf(date);
  const term = activeTerm(db);

  for (const b of blocksOn(db, date)) {
    const start = b.startTime ?? dayStart;
    const end = b.endTime ?? dayEnd;
    const targets = b.scope === "campus" ? db.rooms.map((r) => r.id) : b.roomId ? [b.roomId] : [];
    for (const roomId of targets) {
      out.push({ roomId, start, end, kind: "block", title: b.title, subtitle: blockLabel(b), refId: b.id });
    }
  }

  for (const r of db.rooms) {
    if (r.status === "maintenance") {
      out.push({
        roomId: r.id,
        start: dayStart,
        end: dayEnd,
        kind: "block",
        title: "Under maintenance",
        subtitle: "Maintenance",
        refId: r.id,
      });
    }
  }

  if (weekday !== 0 && isDateInTerm(term, date)) {
    const sections = new Map(db.sections.map((s) => [s.id, s]));
    const subjects = new Map(db.subjects.map((s) => [s.id, s]));
    const people = new Map(db.users.map((u) => [u.id, u]));
    const released = new Map(
      db.classExceptions.filter((e) => e.date === date).map((e) => [e.classScheduleId, e]),
    );
    for (const c of db.classes) {
      if (c.termId !== term!.id || c.day !== weekday) continue;
      const subj = subjects.get(c.subjectId);
      const sec = sections.get(c.sectionId);
      const fac = people.get(c.facultyId);
      const exception = released.get(c.id);
      if (exception && !opts.includeReleased) continue;
      out.push({
        roomId: c.roomId,
        start: c.start,
        end: c.end,
        kind: exception ? "released" : "class",
        title: `${sec?.label ?? "Section"} · ${subj?.code ?? "Subject"}`,
        subtitle: exception ? `Released: ${exception.reason}` : `${subj?.title ?? ""} — ${fac?.name ?? ""}`,
        refId: c.id,
        personId: c.facultyId,
      });
    }
  }

  const people = new Map(db.users.map((u) => [u.id, u]));
  for (const r of db.reservations) {
    if (r.date !== date) continue;
    if (r.status === "approved" || (opts.includePending && r.status === "pending")) {
      out.push({
        roomId: r.roomId,
        start: r.start,
        end: r.end,
        kind: r.status === "approved" ? "reservation" : "pending",
        title: r.title,
        subtitle: people.get(r.requesterId)?.name,
        refId: r.id,
        personId: r.requesterId,
      });
    }
  }

  return out.sort(
    (a, b) => toMinutes(a.start) - toMinutes(b.start) || RANK[a.kind] - RANK[b.kind],
  );
}

function blockLabel(b: CalendarBlock): string {
  return { holiday: "Holiday", suspension: "Class suspension", maintenance: "Maintenance", event: "Campus event" }[b.type];
}

/** First time >= `from` when the room has no blocking occupancy (merging back-to-back ones). */
function nextFreeTime(list: Occupancy[], from: number): number {
  let t = from;
  let moved = true;
  while (moved) {
    moved = false;
    for (const o of list) {
      if (toMinutes(o.start) <= t && t < toMinutes(o.end)) {
        t = toMinutes(o.end);
        moved = true;
      }
    }
  }
  return t;
}

export function roomStatusAt(
  room: Room,
  occupancies: Occupancy[],
  time: string,
  opts: { graceMinutes?: number; reservations?: Db["reservations"]; dayEnd?: string } = {},
): RoomStatus {
  const t = toMinutes(time);
  const mine = occupancies.filter((o) => o.roomId === room.id);
  const blocking = mine.filter(isBlocking);
  const current = blocking
    .filter((o) => toMinutes(o.start) <= t && t < toMinutes(o.end))
    .sort((a, b) => RANK[a.kind] - RANK[b.kind])[0];

  const fmt = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

  if (current) {
    const free = nextFreeTime(blocking, t);
    const dayEnd = opts.dayEnd ? toMinutes(opts.dayEnd) : 24 * 60;
    const base: RoomStatus = {
      state: current.kind === "block" ? "blocked" : current.kind === "class" ? "in_class" : "reserved",
      occupancy: current,
      until: current.end,
      nextFreeAt: free < dayEnd ? fmt(free) : undefined,
    };
    if (current.kind === "reservation" && opts.reservations && opts.graceMinutes !== undefined) {
      const res = opts.reservations.find((r) => r.id === current.refId);
      if (res && !res.checkedInAt && t > toMinutes(res.start) + opts.graceMinutes) {
        return { ...base, state: "unclaimed" };
      }
    }
    return base;
  }

  const nextBusy = blocking
    .filter((o) => toMinutes(o.start) > t)
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))[0];
  const releasedNow = mine.find(
    (o) => o.kind === "released" && toMinutes(o.start) <= t && t < toMinutes(o.end),
  );

  return {
    state: releasedNow ? "released" : "vacant",
    occupancy: releasedNow,
    until: nextBusy?.start,
    nextBusyAt: nextBusy?.start,
  };
}

/** Blocking occupancies in a room that overlap [start, end) on the date. */
export function conflictsInRoom(
  occupancies: Occupancy[],
  roomId: string,
  start: string,
  end: string,
): Occupancy[] {
  return occupancies.filter(
    (o) =>
      o.roomId === roomId &&
      isBlocking(o) &&
      toMinutes(o.start) < toMinutes(end) &&
      toMinutes(start) < toMinutes(o.end),
  );
}
