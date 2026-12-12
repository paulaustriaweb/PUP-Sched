// When a reservation can be cancelled vs. ended early.

import type { Reservation } from "@/types/domain";
import { toMinutes } from "@/lib/time";

export type ReservationPhase = "before" | "during" | "after";

/** Where "now" falls relative to the booked time. */
export function reservationPhase(r: Pick<Reservation, "date" | "start" | "end">, today: string, time: string): ReservationPhase {
  if (r.date > today) return "before";
  if (r.date < today) return "after";
  const t = toMinutes(time);
  if (t <= toMinutes(r.start)) return "before";
  return t < toMinutes(r.end) ? "during" : "after";
}

/**
 * Cancel is for bookings that haven't started (or were never approved).
 * Once an approved booking has started, the room was used: end it early instead.
 */
export function canCancel(r: Pick<Reservation, "status" | "date" | "start" | "end">, today: string, time: string): boolean {
  if (r.status === "pending") return reservationPhase(r, today, time) !== "after";
  return r.status === "approved" && reservationPhase(r, today, time) === "before";
}

export function canEndEarly(r: Pick<Reservation, "status" | "date" | "start" | "end">, today: string, time: string): boolean {
  return r.status === "approved" && reservationPhase(r, today, time) === "during";
}
