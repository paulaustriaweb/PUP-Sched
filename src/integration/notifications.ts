// Integration layer: notifications. In-app notices show in the bell.
// Email/SMS are SIMULATED: they are only stored (notifications with channel
// "email_sim" / "sms_sim"); a real rollout would hand them to an email/SMS gateway.

import { newId, notifications } from "@/data/repositories";
import { getDb } from "@/data/storage";
import { nowFrom } from "@/infrastructure/clock";
import type { Notification } from "@/types/domain";
import { eventBus } from "./eventBus";
import { fmtDate, fmtRange } from "@/lib/time";

type Channel = Notification["channel"];

export function notify(
  userIds: string[],
  msg: { title: string; body: string; link?: string },
  channels: Channel[] = ["in_app"],
) {
  const at = nowFrom(getDb().settings).toISOString();
  notifications.insertMany(
    userIds.flatMap((userId) =>
      channels.map((channel) => ({
        id: newId("ntf"),
        userId,
        channel,
        read: channel !== "in_app",
        createdAt: at,
        ...msg,
      })),
    ),
  );
}

let registered = false;

/** Wire service events to notifications. Called once by the gateway. */
export function registerNotificationHandlers() {
  if (registered) return;
  registered = true;
  eventBus.on((e) => {
    const db = getDb();
    if (e.type === "class.released") return;
    const r = db.reservations.find((x) => x.id === e.reservationId);
    if (!r) return;
    const room = db.rooms.find((x) => x.id === r.roomId)?.code ?? "room";
    const when = `${fmtDate(r.date, "EEE, MMM d")} · ${fmtRange(r.start, r.end)}`;
    const requester = db.users.find((u) => u.id === r.requesterId);

    if (e.type === "reservation.created" && r.status === "pending") {
      const admins = db.users.filter((u) => u.role === "admin" && u.active).map((u) => u.id);
      notify(admins, {
        title: "New room request",
        body: `${requester?.name ?? "Faculty"} requested ${room} for “${r.title}” (${when}).`,
        link: "/admin/requests",
      });
    }
    if (e.type === "reservation.created" && r.status === "approved" && r.requesterId !== undefined) {
      notify([r.requesterId], {
        title: "Reservation confirmed",
        body: `${room} is yours for “${r.title}” (${when}).`,
        link: "/faculty/reservations",
      });
    }
    if (e.type === "reservation.decided") {
      const ok = r.status === "approved";
      notify(
        [r.requesterId],
        {
          title: ok ? "Reservation approved" : "Reservation declined",
          body: `${room} for “${r.title}” (${when}) was ${ok ? "approved" : "declined"}.${r.decisionNote ? ` Note: ${r.decisionNote}` : ""}`,
          link: "/faculty/reservations",
        },
        ["in_app", "email_sim", "sms_sim"],
      );
    }
    if (e.type === "reservation.bumped") {
      notify(
        [r.requesterId],
        {
          title: "Reservation moved out",
          body: `Your reservation of ${room} (${when}) was overridden by the scheduling office. ${r.decisionNote ?? ""}`.trim(),
          link: "/faculty/reservations",
        },
        ["in_app", "email_sim", "sms_sim"],
      );
    }
  });
}
