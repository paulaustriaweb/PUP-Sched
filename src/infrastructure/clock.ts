// Infrastructure: the app clock. In demo mode the admin can move "now" to any date/time;
// the simulated clock keeps ticking from the moment it was set.

import type { Settings } from "@/types/domain";
import { dateKey, timeKey } from "@/lib/time";

export function nowFrom(settings: Pick<Settings, "simulatedNow" | "simulatedSetAt"> | undefined): Date {
  if (settings?.simulatedNow && settings.simulatedSetAt) {
    return new Date(Date.parse(settings.simulatedNow) + (Date.now() - settings.simulatedSetAt));
  }
  return new Date();
}

export function nowKeys(settings: Parameters<typeof nowFrom>[0]) {
  const now = nowFrom(settings);
  return { now, today: dateKey(now), time: timeKey(now) };
}
