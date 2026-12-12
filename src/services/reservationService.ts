// Application layer — Reservation & Availability Service (reservations = priority 2, calendar blocks).

import { call, GatewayError, type Actor } from "@/integration/gateway";
import { blocks, newId, notifications, reservations } from "@/data/repositories";
import { getDb } from "@/data/storage";
import { blockSchema, reservationSchema, type BlockForm, type ReservationForm } from "@/security/schemas";
import { checkReservation, PURPOSE_PRIORITY } from "@/lib/engine/conflicts";
import { canCancel, canEndEarly } from "@/lib/engine/lifecycle";
import { nowKeys } from "@/infrastructure/clock";
import { fmtDate, fmtRange, overlaps, toMinutes } from "@/lib/time";
import type { Db, Reservation } from "@/types/domain";

export async function createReservation(form: ReservationForm) {
  return call(
    {
      perm: "reservation:create",
      action: "reservation.create",
      entity: "reservation",
      audit: (r) => ({ entityId: r.id, details: `${r.title} · ${r.date} ${r.start}–${r.end} · ${r.status}` }),
      events: (r) => [{ type: "reservation.created", reservationId: r.id }],
    },
    (actor: Actor) => {
      const db = getDb();
      const data = reservationSchema.parse(form);
      const { today, time, now } = nowKeys(db.settings);
      const check = checkReservation(db, { ...data, requesterId: actor.id }, { today, nowTime: time });
      if (check.errors.length) throw new GatewayError(409, "This room can't be reserved for that time.", check.errors);
      const auto = actor.role === "admin" || (db.settings.autoApproveMakeup && data.purpose === "makeup");
      return reservations.insert({
        id: newId("res"),
        requesterId: actor.id,
        ...data,
        notes: data.notes || undefined,
        status: auto ? "approved" : "pending",
        createdAt: now.toISOString(),
        ...(auto
          ? { decidedBy: actor.role === "admin" ? actor.id : "system", decidedAt: now.toISOString(), decisionNote: actor.role === "admin" ? undefined : "Auto-approved make-up class" }
          : {}),
      });
    },
  );
}

export async function cancelReservation(id: string) {
  return call(
    {
      perm: "reservation:own",
      action: "reservation.cancel",
      entity: "reservation",
      audit: (r) => ({ entityId: r.id, details: r.title }),
      events: (r) => [{ type: "reservation.cancelled", reservationId: r.id }],
    },
    (actor: Actor) => {
      const r = reservations.get(id);
      if (!r) throw new GatewayError(404, "Reservation not found.");
      if (r.requesterId !== actor.id && actor.role !== "admin") throw new GatewayError(403, "You can only cancel your own reservations.");
      if (!["pending", "approved"].includes(r.status)) throw new GatewayError(409, "This reservation is no longer active.");
      const { today, time } = nowKeys(getDb().settings);
      if (!canCancel(r, today, time)) {
        throw new GatewayError(409, "This reservation has already started. Use “Done early” to free the rest of the time.");
      }
      return reservations.update(id, { status: "cancelled" });
    },
  );
}

/** The room was used, but not for the whole slot: shorten the booking to now so others can take the rest. */
export async function endReservationEarly(id: string) {
  return call(
    {
      perm: "reservation:own",
      action: "reservation.end_early",
      entity: "reservation",
      audit: (r) => ({ entityId: r.id, details: `${r.title} · ended ${fmtRange(r.start, r.end)} (booked until ${r.bookedEnd})` }),
      events: (r) => [{ type: "reservation.ended_early", reservationId: r.id }],
    },
    (actor: Actor) => {
      const r = reservations.get(id);
      if (!r) throw new GatewayError(404, "Reservation not found.");
      if (r.requesterId !== actor.id && actor.role !== "admin") throw new GatewayError(403, "You can only end your own reservations.");
      const { today, time } = nowKeys(getDb().settings);
      if (!canEndEarly(r, today, time)) throw new GatewayError(409, "Only an approved reservation that is in progress can be ended early.");
      return reservations.update(id, { end: time, bookedEnd: r.end });
    },
  );
}

export async function decideReservation(id: string, decision: "approved" | "rejected", note?: string) {
  return call(
    {
      perm: "reservation:decide",
      action: `reservation.${decision === "approved" ? "approve" : "reject"}`,
      entity: "reservation",
      audit: (r) => ({ entityId: r.id, details: `${r.title}${note ? ` — ${note}` : ""}` }),
      events: (r) => [{ type: "reservation.decided", reservationId: r.id }],
    },
    (actor: Actor) => {
      const db = getDb();
      const r = db.reservations.find((x) => x.id === id);
      if (!r) throw new GatewayError(404, "Reservation not found.");
      if (r.status !== "pending") throw new GatewayError(409, "This request was already handled.");
      if (decision === "approved") {
        const { today, time } = nowKeys(db.settings);
        const check = checkReservation(db, r, { today, nowTime: time, excludeReservationId: r.id });
        if (check.errors.length) throw new GatewayError(409, "Can't approve: the slot is no longer free.", check.errors);
      }
      const { now } = nowKeys(db.settings);
      return reservations.update(id, {
        status: decision,
        decidedBy: actor.id,
        decidedAt: now.toISOString(),
        decisionNote: note?.trim() || undefined,
      });
    },
  );
}

/** Admin override: remove an approved reservation (e.g., for an institutional event). */
export async function bumpReservation(id: string, reason: string) {
  return call(
    {
      perm: "reservation:decide",
      action: "reservation.bump",
      entity: "reservation",
      audit: (r) => ({ entityId: r.id, details: reason }),
      events: (r) => [{ type: "reservation.bumped", reservationId: r.id }],
    },
    (actor: Actor) => {
      const r = reservations.get(id);
      if (!r || r.status !== "approved") throw new GatewayError(409, "Only approved reservations can be overridden.");
      if (!reason.trim()) throw new GatewayError(400, "Give a reason so the faculty member knows why.");
      return reservations.update(id, { status: "bumped", decidedBy: actor.id, decisionNote: reason.trim() });
    },
  );
}

export async function checkIn(id: string) {
  return call(
    { perm: "reservation:own", action: "reservation.checkin", entity: "reservation", audit: (r) => ({ entityId: r.id }) },
    (actor: Actor) => {
      const db = getDb();
      const r = db.reservations.find((x) => x.id === id);
      if (!r) throw new GatewayError(404, "Reservation not found.");
      if (r.requesterId !== actor.id) throw new GatewayError(403, "Only the person who reserved can check in.");
      if (r.status !== "approved") throw new GatewayError(409, "Only approved reservations can be checked in.");
      const { today, time, now } = nowKeys(db.settings);
      const t = toMinutes(time);
      if (r.date !== today || t < toMinutes(r.start) - 15 || t >= toMinutes(r.end)) {
        throw new GatewayError(409, `Check-in opens 15 minutes before ${fmtRange(r.start, r.end)} on ${fmtDate(r.date, "MMM d")}.`);
      }
      return reservations.update(id, { checkedInAt: now.toISOString() });
    },
  );
}

/** Pending requests in queue order: purpose priority, then who asked first. */
export function approvalQueue(db: Db): (Reservation & { competing: Reservation[] })[] {
  const pending = db.reservations.filter((r) => r.status === "pending");
  return pending
    .map((r) => ({
      ...r,
      competing: pending.filter(
        (o) => o.id !== r.id && o.roomId === r.roomId && o.date === r.date && overlaps(o.start, o.end, r.start, r.end),
      ),
    }))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        PURPOSE_PRIORITY[a.purpose] - PURPOSE_PRIORITY[b.purpose] ||
        a.createdAt.localeCompare(b.createdAt),
    );
}

export async function saveBlock(id: string | null, form: BlockForm) {
  return call(
    {
      perm: "calendar:manage",
      action: id ? "block.update" : "block.create",
      entity: "calendar",
      audit: (b) => ({ entityId: b.id, details: `${b.title} · ${b.startDate}–${b.endDate}` }),
    },
    () => {
      const d = blockSchema.parse(form);
      if (d.endDate < d.startDate) throw new GatewayError(400, "End date must be on or after start date.");
      if (d.scope === "room" && !d.roomId) throw new GatewayError(400, "Choose a room.");
      if ((d.startTime && !d.endTime) || (!d.startTime && d.endTime)) throw new GatewayError(400, "Give both a start and end time, or neither.");
      const data = { ...d, roomId: d.scope === "room" ? d.roomId : undefined };
      return id ? blocks.update(id, data) : blocks.insert({ id: newId("blk"), ...data });
    },
  );
}

export async function deleteBlock(id: string) {
  return call({ perm: "calendar:manage", action: "block.delete", entity: "calendar", audit: () => ({ entityId: id }) }, () => {
    blocks.remove(id);
    return id;
  });
}

export async function markNotificationsRead(ids: string[]) {
  return call({ perm: "notification:read", action: "notification.read", entity: "notification", audit: () => null }, (actor: Actor) => {
    const set = new Set(ids);
    notifications.replaceAll(
      notifications.list().map((n) => (set.has(n.id) && n.userId === actor.id ? { ...n, read: true } : n)),
    );
    return ids.length;
  });
}
