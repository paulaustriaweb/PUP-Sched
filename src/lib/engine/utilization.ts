// Utilization figures for reports. Based on regular classes + approved reservations.

import type { Db } from "@/types/domain";
import { CLASS_DAYS, addDaysKey, hoursBetween, mondayOf, toMinutes } from "@/lib/time";
import { isBlocking, occupanciesOn } from "./occupancy";

export interface RoomUtil {
  roomId: string;
  classHours: number;
  reservationHours: number;
  availableHours: number;
  percent: number;
}

/** Utilization for the class week (Mon–Sat) that contains `date`. */
export function weekUtilization(db: Db, date: string): RoomUtil[] {
  const monday = mondayOf(date);
  const perDay = hoursBetween(db.settings.dayStart, db.settings.dayEnd);
  const totals = new Map(db.rooms.map((r) => [r.id, { classHours: 0, reservationHours: 0 }]));
  for (let i = 0; i < CLASS_DAYS.length; i++) {
    const d = addDaysKey(monday, i);
    for (const o of occupanciesOn(db, d)) {
      const t = totals.get(o.roomId);
      if (!t) continue;
      if (o.kind === "class") t.classHours += hoursBetween(o.start, o.end);
      if (o.kind === "reservation") t.reservationHours += hoursBetween(o.start, o.end);
    }
  }
  return db.rooms.map((r) => {
    const t = totals.get(r.id)!;
    const availableHours = r.status === "maintenance" ? 0 : perDay * CLASS_DAYS.length;
    const used = t.classHours + t.reservationHours;
    return {
      roomId: r.id,
      ...t,
      availableHours,
      percent: availableHours ? Math.min(100, Math.round((used / availableHours) * 100)) : 0,
    };
  });
}

/** Rooms in use per weekday × hour across the week containing `date`. */
export function hourHeatmap(db: Db, date: string): { day: number; hour: number; count: number }[] {
  const monday = mondayOf(date);
  const startH = Math.floor(toMinutes(db.settings.dayStart) / 60);
  const endH = Math.ceil(toMinutes(db.settings.dayEnd) / 60);
  const cells: { day: number; hour: number; count: number }[] = [];
  for (let i = 0; i < CLASS_DAYS.length; i++) {
    const occ = occupanciesOn(db, addDaysKey(monday, i)).filter(
      (o) => o.kind === "class" || o.kind === "reservation",
    );
    for (let h = startH; h < endH; h++) {
      const a = h * 60;
      const b = a + 60;
      const rooms = new Set(
        occ.filter((o) => toMinutes(o.start) < b && a < toMinutes(o.end)).map((o) => o.roomId),
      );
      cells.push({ day: CLASS_DAYS[i], hour: h, count: rooms.size });
    }
  }
  return cells;
}

/** Rooms occupied at a moment, as a share of usable rooms. */
export function occupancyNow(db: Db, date: string, time: string) {
  const usable = db.rooms.filter((r) => r.status === "available");
  const t = toMinutes(time);
  const busy = new Set(
    occupanciesOn(db, date)
      .filter((o) => isBlocking(o) && o.kind !== "block" && toMinutes(o.start) <= t && t < toMinutes(o.end))
      .map((o) => o.roomId),
  );
  const inUse = usable.filter((r) => busy.has(r.id)).length;
  return { inUse, total: usable.length, percent: usable.length ? Math.round((inUse / usable.length) * 100) : 0 };
}
