"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getDb, subscribe } from "@/data/storage";
import { nowKeys } from "@/infrastructure/clock";
import type { Db } from "@/types/domain";

/** Live snapshot of the local database. null during server render / hydration. */
export function useDb(): Db | null {
  return useSyncExternalStore(subscribe, getDb, () => null);
}

/** The app clock (real or simulated), re-evaluated every 20 seconds. */
export function useNow() {
  const db = useDb();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 20_000);
    return () => clearInterval(id);
  }, []);
  if (!db) return null;
  void tick;
  return nowKeys(db.settings);
}
