// Rule-based room suggestions (not AI): rank vacant rooms for a requested slot.

import type { Db, ReservationPurpose, Room } from "@/types/domain";
import { overlaps, toMinutes, weekdayOf } from "@/lib/time";
import { conflictsInRoom, occupanciesOn } from "./occupancy";

export interface SuggestionInput {
  date: string;
  start: string;
  end: string;
  attendees: number;
  purpose: ReservationPurpose;
  features?: string[];
  requesterId?: string;
}

export interface Suggestion {
  room: Room;
  available: boolean;
  score: number;
  reasons: string[];
  conflicts: string[];
}

const PREFERRED_TYPES: Record<ReservationPurpose, Room["type"][]> = {
  exam: ["lecture", "computer_lab"],
  makeup: ["lecture", "computer_lab"],
  consultation: ["lecture", "other"],
  meeting: ["lecture", "hall", "avr", "other"],
  event: ["hall", "court", "avr"],
  other: ["lecture", "other"],
};

export function suggestRooms(db: Db, input: SuggestionInput): Suggestion[] {
  const occ = occupanciesOn(db, input.date);
  const features = input.features ?? [];

  // Floor of the requester's class right before or after the slot, if any.
  let nearFloor: number | undefined;
  if (input.requesterId) {
    const wd = weekdayOf(input.date);
    const own = db.classes
      .filter((c) => c.facultyId === input.requesterId && c.day === wd)
      .sort(
        (a, b) =>
          Math.abs(toMinutes(a.end) - toMinutes(input.start)) -
          Math.abs(toMinutes(b.end) - toMinutes(input.start)),
      )[0];
    nearFloor = own ? db.rooms.find((r) => r.id === own.roomId)?.floor : undefined;
  }

  return db.rooms
    .map((room) => {
      const conflicts = conflictsInRoom(occ, room.id, input.start, input.end).map(
        (c) => `${c.title} (${c.start}–${c.end})`,
      );
      const reasons: string[] = [];
      let score = 0;
      const fits = room.capacity >= input.attendees;
      if (PREFERRED_TYPES[input.purpose].includes(room.type)) {
        score += 30;
        reasons.push("Good fit for this purpose");
      }
      if (fits) {
        // Prefer the smallest room that fits.
        const slack = room.capacity - input.attendees;
        score += Math.max(0, 25 - slack / 4);
        if (slack <= 15) reasons.push("Right size");
      }
      const matched = features.filter((f) => room.features.includes(f));
      score += matched.length * 10;
      if (features.length && matched.length === features.length) reasons.push("Has what you need");
      if (nearFloor !== undefined && room.floor === nearFloor) {
        score += 8;
        reasons.push("Same floor as your class");
      }
      const pendingHere = db.reservations.some(
        (r) =>
          r.status === "pending" &&
          r.roomId === room.id &&
          r.date === input.date &&
          overlaps(r.start, r.end, input.start, input.end),
      );
      if (pendingHere) score -= 12;
      return {
        room,
        available: conflicts.length === 0 && fits && room.status === "available",
        score,
        reasons,
        conflicts: fits ? conflicts : [...conflicts, `Fits only ${room.capacity}`],
      };
    })
    .sort((a, b) => Number(b.available) - Number(a.available) || b.score - a.score);
}
