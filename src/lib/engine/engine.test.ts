import { describe, expect, it } from "vitest";
import { buildSeed } from "@/data/seed";
import type { Db } from "@/types/domain";
import { addDaysKey, dateKey, weekdayOf } from "@/lib/time";
import { occupanciesOn, roomStatusAt } from "./occupancy";
import { checkClass, checkReservation, checkTiming } from "./conflicts";
import { suggestRooms } from "./suggestions";

// Fixed "real" time: a Monday morning, inside class hours.
const REAL = new Date("2026-12-14T09:00:00");
const fresh = (): Db => buildSeed(REAL);
const TODAY = dateKey(REAL);

function nextWeekday(day: number): string {
  let d = addDaysKey(TODAY, 1);
  while (weekdayOf(d) !== day) d = addDaysKey(d, 1);
  return d;
}

describe("seed", () => {
  it("builds a clash-free regular timetable", () => {
    const db = fresh();
    expect(db.classes.length).toBeGreaterThan(60);
    for (const c of db.classes) {
      const { id, ...input } = c;
      expect(checkClass(db, input, id).errors).toEqual([]);
    }
  });

  it("uses the real clock when inside class hours", () => {
    expect(fresh().settings.simulatedNow).toBeUndefined();
  });

  it("starts a simulated clock on Sundays", () => {
    const db = buildSeed(new Date("2026-12-13T15:00:00"));
    expect(db.settings.simulatedNow).toBeDefined();
    expect(new Date(db.settings.simulatedNow!).getDay()).toBe(1);
  });
});

describe("reservations", () => {
  it("refuses a slot that overlaps a regular class", () => {
    const db = fresh();
    const cls = db.classes[0];
    const date = nextWeekday(cls.day);
    const res = checkReservation(
      db,
      { roomId: cls.roomId, requesterId: "fac_garcia", date, start: cls.start, end: cls.end, attendees: 10, purpose: "makeup" },
      { today: TODAY, nowTime: "09:00" },
    );
    expect(res.errors.join(" ")).toMatch(/regular class/);
  });

  it("allows the slot once the class is released for that date", () => {
    const db = fresh();
    const cls = db.classes.find((c) => c.facultyId !== "fac_garcia")!;
    const date = nextWeekday(cls.day);
    db.classExceptions.push({
      id: "x", classScheduleId: cls.id, date, type: "cancelled", reason: "test", createdBy: cls.facultyId, createdAt: "",
    });
    const res = checkReservation(
      db,
      { roomId: cls.roomId, requesterId: "fac_garcia", date, start: cls.start, end: cls.end, attendees: 10, purpose: "makeup" },
      { today: TODAY, nowTime: "09:00" },
    );
    // Only the requester's own schedule could still block it.
    expect(res.errors.filter((e) => /regular class/.test(e))).toEqual([]);
    const occ = occupanciesOn(db, date, { includeReleased: true });
    const room = db.rooms.find((r) => r.id === cls.roomId)!;
    expect(roomStatusAt(room, occ, cls.start).state).toBe("released");
  });

  it("refuses past times, Sundays, oversize groups and long bookings", () => {
    const db = fresh();
    const room = db.rooms.find((r) => r.code === "201")!;
    const sunday = nextWeekday(0);
    const res = checkReservation(
      db,
      { roomId: room.id, requesterId: "fac_garcia", date: sunday, start: "07:00", end: "13:00", attendees: 500, purpose: "meeting" },
      { today: TODAY, nowTime: "09:00" },
    );
    const text = res.errors.join(" ");
    expect(text).toMatch(/Sundays/);
    expect(text).toMatch(/fits/);
    expect(text).toMatch(/at most 5 hours/);
  });

  it("flags date/time problems before a room is chosen", () => {
    const db = fresh();
    const ctx = { today: TODAY, nowTime: "09:00" };
    expect(checkTiming(db, { date: nextWeekday(1), start: "13:00", end: "18:00" }, ctx)).toEqual([]);
    expect(checkTiming(db, { date: nextWeekday(1), start: "13:00", end: "18:30" }, ctx).join(" ")).toMatch(/at most 5 hours/);
    expect(checkTiming(db, { date: `${TODAY.slice(0, 4)}-12-25`, start: "09:00", end: "10:00" }, ctx).join(" ")).toMatch(/closed that day: Christmas/);
  });

  it("allows a reservation of exactly 5 hours", () => {
    const db = fresh();
    const room = db.rooms.find((r) => r.code === "201")!;
    const res = checkReservation(
      db,
      { roomId: room.id, requesterId: "fac_garcia", date: nextWeekday(1), start: "07:00", end: "12:00", attendees: 5, purpose: "meeting" },
      { today: TODAY, nowTime: "09:00" },
    );
    expect(res.errors.join(" ")).not.toMatch(/at most/);
  });

  it("refuses double-booking the requester", () => {
    const db = fresh();
    const cls = db.classes[0];
    const date = nextWeekday(cls.day);
    const other = db.rooms.find((r) => r.id !== cls.roomId && r.status === "available" && r.type === "lecture")!;
    const res = checkReservation(
      db,
      { roomId: other.id, requesterId: cls.facultyId, date, start: cls.start, end: cls.end, attendees: 5, purpose: "consultation" },
      { today: TODAY, nowTime: "09:00" },
    );
    expect(res.errors.join(" ")).toMatch(/already have a class/);
  });

  it("blocks campus holidays", () => {
    const db = fresh();
    const room = db.rooms.find((r) => r.code === "201")!;
    const res = checkReservation(
      db,
      { roomId: room.id, requesterId: "fac_garcia", date: `${TODAY.slice(0, 4)}-12-25`, start: "08:00", end: "09:00", attendees: 5, purpose: "meeting" },
      { today: TODAY, nowTime: "09:00" },
    );
    expect(res.errors.join(" ")).toMatch(/Christmas/);
  });
});

describe("room status", () => {
  it("shows in_class during a regular class and vacant otherwise", () => {
    const db = fresh();
    const cls = db.classes.find((c) => c.day === weekdayOf(TODAY))!;
    const occ = occupanciesOn(db, TODAY);
    const room = db.rooms.find((r) => r.id === cls.roomId)!;
    const s = roomStatusAt(room, occ, cls.start);
    expect(["in_class", "released"]).toContain(s.state === "in_class" ? "in_class" : s.state);
    expect(roomStatusAt(room, occ, "06:00").state).toBe("vacant");
  });

  it("shows maintenance rooms as blocked", () => {
    const db = fresh();
    const room = db.rooms.find((r) => r.status === "maintenance")!;
    expect(roomStatusAt(room, occupanciesOn(db, TODAY), "10:00").state).toBe("blocked");
  });
});

describe("suggestions", () => {
  it("ranks available rooms first and never suggests clashing rooms as available", () => {
    const db = fresh();
    const date = nextWeekday(2);
    const list = suggestRooms(db, { date, start: "10:30", end: "12:00", attendees: 30, purpose: "makeup" });
    const firstUnavailable = list.findIndex((s) => !s.available);
    if (firstUnavailable >= 0) expect(list.slice(firstUnavailable).every((s) => !s.available)).toBe(true);
    for (const s of list.filter((x) => x.available)) {
      const r = checkReservation(
        db,
        { roomId: s.room.id, requesterId: "adm_office", date, start: "10:30", end: "12:00", attendees: 30, purpose: "makeup" },
        { today: TODAY, nowTime: "09:00" },
      );
      expect(r.errors).toEqual([]);
    }
  });
});
