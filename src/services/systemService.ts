// Infrastructure-facing service: demo clock, settings, data reset/backup, service health.

import { call, GatewayError } from "@/integration/gateway";
import { getDb, replaceDb, resetDb, saveSettings } from "@/data/storage";
import type { Db, Settings } from "@/types/domain";

export async function setDemoClock(iso: string | null) {
  return call(
    // Demo tool: anyone may move the clock while presenting the prototype. Still audited.
    { action: "system.clock", entity: "settings", audit: () => ({ details: iso ?? "real time" }) },
    () => {
      const s = getDb().settings;
      const next: Settings = iso
        ? { ...s, simulatedNow: iso, simulatedSetAt: Date.now() }
        : { ...s, simulatedNow: undefined, simulatedSetAt: undefined };
      saveSettings(next);
      return next;
    },
  );
}

export async function updateSettings(patch: Partial<Settings>) {
  return call(
    { perm: "system:manage", action: "system.settings", entity: "settings", audit: () => ({ details: JSON.stringify(patch) }) },
    () => {
      const next = { ...getDb().settings, ...patch };
      saveSettings(next);
      return next;
    },
  );
}

export async function resetDemoData() {
  return call({ perm: "system:manage", action: "system.reset", entity: "database", audit: () => null }, () => {
    resetDb();
    return true;
  });
}

export function exportBackup(): string {
  return JSON.stringify({ app: "pup-sched", exportedAt: new Date().toISOString(), data: getDb() }, null, 2);
}

export async function importBackup(text: string) {
  return call({ perm: "system:manage", action: "system.import", entity: "database", audit: () => ({ details: "Backup restored" }) }, () => {
    let parsed: { app?: string; data?: Db };
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new GatewayError(400, "That file is not valid JSON.");
    }
    if (parsed.app !== "pup-sched" || !parsed.data?.rooms || !parsed.data?.settings) {
      throw new GatewayError(400, "That file is not a PUP-Sched backup.");
    }
    replaceDb(parsed.data);
    return true;
  });
}

/** Simulated health of each application service (the prototype has no servers). */
export function serviceHealth(db: Db) {
  return [
    { name: "User Management Service", records: db.users.length, unit: "accounts" },
    { name: "Room Management Service", records: db.rooms.length, unit: "rooms" },
    { name: "Class Schedule Service", records: db.classes.length, unit: "regular classes" },
    { name: "Reservation & Availability Service", records: db.reservations.length, unit: "reservations" },
  ].map((s, i) => ({ ...s, status: "operational" as const, latencyMs: 140 + ((s.records * 7 + i * 31) % 160) }));
}
