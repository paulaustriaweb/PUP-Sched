// Data layer: a tiny document store on top of the browser's localStorage.
// Every collection is stored under its own versioned key, e.g. "pupsched:v1:rooms".
// Nothing outside src/data should touch localStorage for app data.

import { STORAGE_PREFIX } from "@/infrastructure/config";
import type { CollectionName, Db, Settings } from "@/types/domain";
import { buildSeed } from "./seed";

const COLLECTIONS: CollectionName[] = [
  "users",
  "buildings",
  "rooms",
  "terms",
  "sections",
  "subjects",
  "classes",
  "classExceptions",
  "reservations",
  "blocks",
  "notifications",
  "audit",
];

const SEEDED_KEY = `${STORAGE_PREFIX}seededAt`;
const SETTINGS_KEY = `${STORAGE_PREFIX}settings`;

let cache: Db | null = null;
const listeners = new Set<() => void>();

export const isBrowser = () => typeof window !== "undefined";

function key(name: string) {
  return `${STORAGE_PREFIX}${name}`;
}

function readJson<T>(k: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeDb(db: Db) {
  for (const name of COLLECTIONS) {
    window.localStorage.setItem(key(name), JSON.stringify(db[name]));
  }
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(db.settings));
}

/** Remove data saved by older versions of the app (different storage prefix). */
function dropOldVersions() {
  const ls = window.localStorage;
  const stale = Object.keys(ls).filter((k) => /^pupsched:v\d+:/.test(k) && !k.startsWith(STORAGE_PREFIX));
  stale.forEach((k) => ls.removeItem(k));
}

function ensureSeeded() {
  if (window.localStorage.getItem(SEEDED_KEY)) return;
  dropOldVersions();
  writeDb(buildSeed(new Date()));
  window.localStorage.setItem(SEEDED_KEY, new Date().toISOString());
}

/** Full snapshot of the database. Cached in memory until something changes. */
export function getDb(): Db {
  if (!isBrowser()) throw new Error("Data layer is only available in the browser.");
  if (cache) return cache;
  ensureSeeded();
  const db = {} as Db;
  for (const name of COLLECTIONS) {
    (db as unknown as Record<string, unknown>)[name] = readJson(key(name), []);
  }
  db.settings = readJson<Settings>(SETTINGS_KEY, buildSeed(new Date()).settings);
  cache = db;
  return db;
}

export function saveCollection<K extends CollectionName>(name: K, items: Db[K]) {
  const db = getDb();
  cache = { ...db, [name]: items };
  window.localStorage.setItem(key(name), JSON.stringify(items));
  emitChange();
}

export function saveSettings(settings: Settings) {
  const db = getDb();
  cache = { ...db, settings };
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  emitChange();
}

export function replaceDb(db: Db) {
  writeDb(db);
  window.localStorage.setItem(SEEDED_KEY, new Date().toISOString());
  cache = null;
  emitChange();
}

export function resetDb() {
  replaceDb(buildSeed(new Date()));
}

export function seededAt(): string | null {
  return isBrowser() ? window.localStorage.getItem(SEEDED_KEY) : null;
}

/** Approximate bytes used by PUP-Sched in localStorage. */
export function storageUsage(): { bytes: number; perCollection: Record<string, number> } {
  const perCollection: Record<string, number> = {};
  let bytes = 0;
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (!k || !k.startsWith(STORAGE_PREFIX)) continue;
    const size = (window.localStorage.getItem(k)?.length ?? 0) * 2;
    perCollection[k.slice(STORAGE_PREFIX.length)] = size;
    bytes += size;
  }
  return { bytes, perCollection };
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function emitChange() {
  listeners.forEach((fn) => fn());
}

// Other tabs changed the data: drop the cache and notify.
if (isBrowser()) {
  window.addEventListener("storage", (e) => {
    if (e.key && e.key.startsWith(STORAGE_PREFIX)) {
      cache = null;
      emitChange();
    }
  });
}
