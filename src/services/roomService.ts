// Application layer — Room Management Service.

import { call, GatewayError } from "@/integration/gateway";
import { classes, newId, reservations, rooms } from "@/data/repositories";
import { roomSchema, type RoomForm } from "@/security/schemas";
import { getDb } from "@/data/storage";
import { nowKeys } from "@/infrastructure/clock";

export const ROOM_TYPE_LABEL = {
  lecture: "Lecture room",
  computer_lab: "Computer lab",
  specialized_lab: "Specialized lab",
  avr: "Audio-visual room",
  hall: "Hall",
  court: "Covered court",
  other: "Other",
} as const;

export const FEATURE_OPTIONS = [
  "projector",
  "tv",
  "aircon",
  "whiteboard",
  "pcs",
  "sound system",
  "stage",
  "lab tables",
  "sink",
  "kitchen equipment",
];

export async function saveRoom(id: string | null, form: RoomForm) {
  return call(
    {
      perm: "room:manage",
      action: id ? "room.update" : "room.create",
      entity: "room",
      audit: (r) => ({ entityId: r.id, details: `${r.code} · ${r.status}` }),
    },
    () => {
      const data = roomSchema.parse(form);
      const dup = rooms.list().find((r) => r.code.toLowerCase() === data.code.toLowerCase() && r.id !== id);
      if (dup) throw new GatewayError(409, `Room code ${data.code} already exists.`);
      if (id) return rooms.update(id, data);
      return rooms.insert({ id: newId("rm"), buildingId: getDb().buildings[0].id, ...data });
    },
  );
}

export async function setRoomStatus(id: string, status: "available" | "maintenance") {
  return call(
    { perm: "room:manage", action: "room.status", entity: "room", audit: (r) => ({ entityId: r.id, details: status }) },
    () => rooms.update(id, { status }),
  );
}

export async function deleteRoom(id: string) {
  return call(
    { perm: "room:manage", action: "room.delete", entity: "room", audit: () => ({ entityId: id }) },
    () => {
      const { today } = nowKeys(getDb().settings);
      if (classes.list().some((c) => c.roomId === id)) {
        throw new GatewayError(409, "This room still has regular classes. Move them first, or set it to maintenance.");
      }
      if (reservations.list().some((r) => r.roomId === id && r.date >= today && ["approved", "pending"].includes(r.status))) {
        throw new GatewayError(409, "This room has upcoming reservations.");
      }
      rooms.remove(id);
      return id;
    },
  );
}
