// Security layer: demo authentication. Passwords are compared as SHA-256 hashes;
// the session lives in localStorage and expires after SESSION_HOURS.
// A real deployment would replace this with the university's SSO.

"use client";

import { useSyncExternalStore } from "react";
import { SESSION_HOURS } from "@/infrastructure/config";
import { getDb } from "@/data/storage";
import type { User } from "@/types/domain";

const KEY = "pupsched:session";

export interface Session {
  userId: string;
  role: User["role"];
  name: string;
  expiresAt: number;
}

const listeners = new Set<() => void>();
let lastRaw: string | null | undefined;
let lastParsed: Session | null = null;

function read(): Session | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(KEY);
  if (raw === lastRaw) return lastParsed;
  lastRaw = raw;
  try {
    const s = raw ? (JSON.parse(raw) as Session) : null;
    lastParsed = s && s.expiresAt > Date.now() ? s : null;
  } catch {
    lastParsed = null;
  }
  return lastParsed;
}

export function getSession(): Session | null {
  const s = read();
  if (!s) return null;
  const user = getDb().users.find((u) => u.id === s.userId);
  return user && user.active ? s : null;
}

function write(s: Session | null) {
  if (s) window.localStorage.setItem(KEY, JSON.stringify(s));
  else window.localStorage.removeItem(KEY);
  listeners.forEach((fn) => fn());
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyCredentials(email: string, password: string): Promise<User> {
  const user = getDb().users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  const hash = await sha256(password);
  if (!user || user.passwordHash !== hash) throw new Error("Wrong email or password.");
  if (!user.active) throw new Error("This account is deactivated. Contact the scheduling office.");
  return user;
}

export function startSession(user: User): Session {
  const s: Session = {
    userId: user.id,
    role: user.role,
    name: user.name,
    expiresAt: Date.now() + SESSION_HOURS * 3600_000,
  };
  write(s);
  return s;
}

export function endSession() {
  write(null);
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

/** undefined while hydrating on the client, null when logged out. */
export function useSession(): Session | null | undefined {
  return useSyncExternalStore(subscribe, read, () => undefined);
}
