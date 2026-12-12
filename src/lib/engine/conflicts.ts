// Conflict & priority rules for reservations and regular class schedules.

import type { ClassSchedule, Db, Reservation, ReservationPurpose } from "@/types/domain";
import { addDaysKey, fmtRange, hoursBetween, overlaps, toMinutes, weekdayOf, DAY_NAMES } from "@/lib/time";
import { activeTerm, blocksOn, conflictsInRoom, isDateInTerm, occupanciesOn } from "./occupancy";

export interface CheckResult {
  errors: string[];
  warnings: string[];
}

export type ReservationInput = Pick<
  Reservation,
  "roomId" | "requesterId" | "date" | "start" | "end" | "attendees" | "purpose"
>;

/** Queue order for competing pending requests: lower = served first. */
export const PURPOSE_PRIORITY: Record<ReservationPurpose, number> = {
  exam: 0,
  makeup: 1,
  consultation: 2,
  meeting: 3,
  event: 4,
  other: 5,
};

export const PURPOSE_LABEL: Record<ReservationPurpose, string> = {
  exam: "Exam",
  makeup: "Make-up class",
  consultation: "Consultation",
  meeting: "Meeting",
  event: "Event / activity",
  other: "Other",
};

/**
 * Rules that depend only on the date and time, not on the room — so a form can
 * warn about them before a room is picked.
 */
export function checkTiming(
  db: Db,
  input: Pick<ReservationInput, "date" | "start" | "end">,
  ctx: { today: string; nowTime: string },
): string[] {
  const errors: string[] = [];
  const s = db.settings;
  if (toMinutes(input.end) <= toMinutes(input.start)) errors.push("End time must be after start time.");
  if (toMinutes(input.start) < toMinutes(s.dayStart) || toMinutes(input.end) > toMinutes(s.dayEnd)) {
    errors.push(`Reservations must be within campus hours (${fmtRange(s.dayStart, s.dayEnd)}).`);
  }
  if (hoursBetween(input.start, input.end) > s.maxReservationHours) {
    errors.push(`A reservation can be at most ${s.maxReservationHours} hours.`);
  }
  if (input.date < ctx.today || (input.date === ctx.today && toMinutes(input.start) < toMinutes(ctx.nowTime))) {
    errors.push("You can't reserve a time that has already passed.");
  }
  if (input.date > addDaysKey(ctx.today, s.advanceBookingDays)) {
    errors.push(`Reservations open only ${s.advanceBookingDays} days ahead.`);
  }
  if (weekdayOf(input.date) === 0) errors.push("The campus has no classes on Sundays.");
  for (const b of blocksOn(db, input.date)) {
    if (b.scope !== "campus") continue;
    const allDay = !b.startTime || !b.endTime;
    if (allDay || overlaps(b.startTime!, b.endTime!, input.start, input.end)) {
      errors.push(`The campus is closed${allDay ? " that day" : ` ${fmtRange(b.startTime!, b.endTime!)}`}: ${b.title}.`);
    }
  }
  return errors;
}

export function checkReservation(
  db: Db,
  input: ReservationInput,
  ctx: { today: string; nowTime: string; excludeReservationId?: string },
): CheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const room = db.rooms.find((r) => r.id === input.roomId);

  if (!room) return { errors: ["Room not found."], warnings };
  errors.push(...checkTiming(db, input, ctx));
  if (input.attendees > room.capacity) {
    errors.push(`${room.code} fits ${room.capacity} people; you entered ${input.attendees}.`);
  }

  const dbWithout: Db = input && ctx.excludeReservationId
    ? { ...db, reservations: db.reservations.filter((r) => r.id !== ctx.excludeReservationId) }
    : db;
  const occ = occupanciesOn(dbWithout, input.date);

  for (const c of conflictsInRoom(occ, input.roomId, input.start, input.end)) {
    if (c.kind === "block") {
      // Campus-wide closures are already reported by checkTiming.
      const campusWide = db.blocks.some((b) => b.id === c.refId && b.scope === "campus");
      if (!campusWide) errors.push(`${room.code} is unavailable: ${c.title} (${fmtRange(c.start, c.end)}).`);
    }
    else if (c.kind === "class")
      errors.push(
        `${room.code} has a regular class: ${c.title} (${fmtRange(c.start, c.end)}). Regular classes have priority.`,
      );
    else errors.push(`${room.code} is already reserved: “${c.title}” (${fmtRange(c.start, c.end)}).`);
  }

  // The requester can't be in two places at once.
  const own = occ.filter(
    (o) =>
      o.personId === input.requesterId &&
      o.roomId !== input.roomId &&
      (o.kind === "class" || o.kind === "reservation") &&
      overlaps(o.start, o.end, input.start, input.end),
  );
  for (const o of own) {
    const where = db.rooms.find((r) => r.id === o.roomId)?.code ?? "another room";
    errors.push(`You already have ${o.kind === "class" ? "a class" : "a reservation"} at that time: ${o.title} in ${where}.`);
  }

  const competing = dbWithout.reservations.filter(
    (r) =>
      r.status === "pending" &&
      r.roomId === input.roomId &&
      r.date === input.date &&
      overlaps(r.start, r.end, input.start, input.end),
  );
  if (competing.length) {
    warnings.push(
      `${competing.length} other pending request${competing.length > 1 ? "s" : ""} for this room and time. The admin decides by purpose, then by who asked first.`,
    );
  }
  if (room.type === "computer_lab" && !["makeup", "exam"].includes(input.purpose)) {
    warnings.push("Computer labs are usually kept for classes and exams.");
  }

  return { errors: unique(errors), warnings };
}

export type ClassInput = Omit<ClassSchedule, "id">;

export function checkClass(db: Db, input: ClassInput, excludeId?: string): CheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const room = db.rooms.find((r) => r.id === input.roomId);
  const section = db.sections.find((s) => s.id === input.sectionId);
  const subject = db.subjects.find((s) => s.id === input.subjectId);
  const label = (c: ClassSchedule) => {
    const sec = db.sections.find((s) => s.id === c.sectionId)?.label;
    const sub = db.subjects.find((s) => s.id === c.subjectId)?.code;
    return `${sec} · ${sub} (${DAY_NAMES[c.day]} ${fmtRange(c.start, c.end)})`;
  };

  if (!room) errors.push("Choose a room.");
  if (toMinutes(input.end) <= toMinutes(input.start)) errors.push("End time must be after start time.");
  if (room?.status === "maintenance") errors.push(`${room.code} is under maintenance.`);

  const sameSlot = db.classes.filter(
    (c) =>
      c.id !== excludeId &&
      c.termId === input.termId &&
      c.day === input.day &&
      overlaps(c.start, c.end, input.start, input.end),
  );
  for (const c of sameSlot) {
    if (c.roomId === input.roomId) errors.push(`Room clash with ${label(c)}.`);
    if (c.facultyId === input.facultyId) errors.push(`Faculty clash: already teaching ${label(c)}.`);
    if (c.sectionId === input.sectionId) errors.push(`Section clash: already has ${label(c)}.`);
  }

  if (room && section && section.size > room.capacity) {
    warnings.push(`${section.label} has ${section.size} students but ${room.code} fits ${room.capacity}.`);
  }
  if (room && subject?.kind === "lab" && room.type !== "computer_lab" && room.type !== "specialized_lab") {
    warnings.push(`${subject.code} is a lab subject but ${room.code} is not a lab.`);
  }

  return { errors: unique(errors), warnings };
}

/** Can a reservation still be placed after a regular class is released? Used for the "Released" badge. */
export function isReleasable(db: Db, classId: string, date: string): boolean {
  const c = db.classes.find((x) => x.id === classId);
  const term = activeTerm(db);
  return !!c && weekdayOf(date) === c.day && isDateInTerm(term, date);
}

function unique(list: string[]) {
  return Array.from(new Set(list));
}
