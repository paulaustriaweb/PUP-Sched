// Read-side helpers for pages: pure functions over a Db snapshot.

import type { Db, Occupancy, Room, RoomStatus } from "@/types/domain";
import { occupanciesOn, roomStatusAt } from "@/lib/engine/occupancy";
import { CLASS_DAYS, addDaysKey, mondayOf } from "@/lib/time";
import type { GridEvent } from "@/components/schedule/timetable-grid";

export interface RoomView {
  room: Room;
  status: RoomStatus;
  day: Occupancy[];
}

export function roomsWithStatus(db: Db, date: string, time: string): RoomView[] {
  const occ = occupanciesOn(db, date, { includeReleased: true });
  return db.rooms
    .map((room) => ({
      room,
      status: roomStatusAt(room, occ, time, {
        graceMinutes: db.settings.checkInGraceMinutes,
        reservations: db.reservations,
        dayEnd: db.settings.dayEnd,
      }),
      day: occ.filter((o) => o.roomId === room.id),
    }))
    .sort((a, b) => a.room.floor - b.room.floor || a.room.code.localeCompare(b.room.code));
}

export function weekDates(anyDate: string): Record<number, string> {
  const monday = mondayOf(anyDate);
  return Object.fromEntries(CLASS_DAYS.map((d, i) => [d, addDaysKey(monday, i)]));
}

export type WeekFilter = { roomId: string } | { sectionId: string } | { facultyId: string };

export function weekEvents(db: Db, anyDate: string, filter: WeekFilter, includePending = false): GridEvent[] {
  const dates = weekDates(anyDate);
  const classes = new Map(db.classes.map((c) => [c.id, c]));
  const rooms = new Map(db.rooms.map((r) => [r.id, r]));
  const out: GridEvent[] = [];
  for (const d of CLASS_DAYS) {
    const occ = occupanciesOn(db, dates[d], { includePending, includeReleased: true });
    for (const o of occ) {
      const cls = o.kind === "class" || o.kind === "released" ? classes.get(o.refId) : undefined;
      let match = false;
      if ("roomId" in filter) match = o.roomId === filter.roomId;
      else if ("sectionId" in filter) match = !!cls && cls.sectionId === filter.sectionId;
      else match = o.personId === filter.facultyId && o.kind !== "block";
      // Campus-wide blocks show once on person/section views.
      if (!match && o.kind === "block" && !("roomId" in filter) && o.roomId === db.rooms[0]?.id) {
        const blk = db.blocks.find((b) => b.id === o.refId);
        match = blk?.scope === "campus";
      }
      if (!match) continue;
      const room = rooms.get(o.roomId);
      out.push({
        id: `${o.kind}-${o.refId}-${d}-${o.roomId}`,
        day: d,
        start: o.start,
        end: o.end,
        title: o.title,
        subtitle: o.subtitle,
        meta: "roomId" in filter || o.kind === "block" ? undefined : room?.code,
        kind: o.kind,
        href: "roomId" in filter ? undefined : room ? `/rooms/${room.id}` : undefined,
      });
    }
  }
  return out;
}
