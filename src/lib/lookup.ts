import type { Db } from "@/types/domain";

/** Fast id → record maps for display. */
export function lookup(db: Db) {
  const m = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
  return {
    rooms: m(db.rooms),
    users: m(db.users),
    sections: m(db.sections),
    subjects: m(db.subjects),
    classes: m(db.classes),
  };
}
