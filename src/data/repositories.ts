// Repository per collection. Services use these; the UI never does.

import type { CollectionName, Db } from "@/types/domain";
import { getDb, saveCollection } from "./storage";

type Item<K extends CollectionName> = Db[K][number];

export function newId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${rand}`;
}

export function repo<K extends CollectionName>(name: K) {
  const all = () => getDb()[name] as Item<K>[];
  const save = (items: Item<K>[]) => saveCollection(name, items as Db[K]);

  return {
    list: all,
    get(id: string): Item<K> | undefined {
      return all().find((x) => (x as { id: string }).id === id);
    },
    insert(item: Item<K>): Item<K> {
      save([...all(), item]);
      return item;
    },
    insertMany(items: Item<K>[]) {
      save([...all(), ...items]);
    },
    update(id: string, patch: Partial<Item<K>>): Item<K> {
      let updated: Item<K> | undefined;
      save(
        all().map((x) => {
          if ((x as { id: string }).id !== id) return x;
          updated = { ...x, ...patch };
          return updated;
        }),
      );
      if (!updated) throw new Error(`${name}: record ${id} not found`);
      return updated;
    },
    remove(id: string) {
      save(all().filter((x) => (x as { id: string }).id !== id));
    },
    replaceAll(items: Item<K>[]) {
      save(items);
    },
  };
}

export const users = repo("users");
export const buildings = repo("buildings");
export const rooms = repo("rooms");
export const terms = repo("terms");
export const sections = repo("sections");
export const subjects = repo("subjects");
export const classes = repo("classes");
export const classExceptions = repo("classExceptions");
export const reservations = repo("reservations");
export const blocks = repo("blocks");
export const notifications = repo("notifications");
export const audit = repo("audit");
