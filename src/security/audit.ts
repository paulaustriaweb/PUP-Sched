// Security layer: append-only audit log of every write (who, what, when).

import { audit, newId } from "@/data/repositories";
import { getDb } from "@/data/storage";
import { nowFrom } from "@/infrastructure/clock";

const MAX_ENTRIES = 1000;

export function record(actorId: string, action: string, entity: string, entityId?: string, details?: string) {
  const entry = {
    id: newId("aud"),
    actorId,
    action,
    entity,
    entityId,
    details,
    at: nowFrom(getDb().settings).toISOString(),
  };
  const list = [...audit.list(), entry];
  audit.replaceAll(list.slice(-MAX_ENTRIES));
}
