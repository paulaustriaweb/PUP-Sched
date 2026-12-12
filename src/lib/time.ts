import { addDays, format, parseISO } from "date-fns";

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
/** Class days used across the app: Monday (1) … Saturday (6). */
export const CLASS_DAYS = [1, 2, 3, 4, 5, 6] as const;

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function fromMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "13:30" -> "1:30 PM" */
export function fmtTime(hhmm: string): string {
  const mins = toMinutes(hhmm);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function fmtRange(start: string, end: string): string {
  return `${fmtTime(start)} – ${fmtTime(end)}`;
}

/** Overlap of half-open ranges [aStart, aEnd) and [bStart, bEnd). */
export function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

export function dateKey(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

export function timeKey(d: Date): string {
  return format(d, "HH:mm");
}

export function parseDate(key: string): Date {
  return parseISO(key);
}

/** 0 = Sunday … 6 = Saturday, same as Date#getDay. */
export function weekdayOf(key: string): number {
  return parseISO(key).getDay();
}

export function fmtDate(key: string, pattern = "EEE, MMM d, yyyy"): string {
  return format(parseISO(key), pattern);
}

export function addDaysKey(key: string, days: number): string {
  return dateKey(addDays(parseISO(key), days));
}

export function hoursBetween(start: string, end: string): number {
  return (toMinutes(end) - toMinutes(start)) / 60;
}

/** Monday of the week that contains `key`. Sunday maps to the following Monday. */
export function mondayOf(key: string): string {
  const wd = weekdayOf(key);
  if (wd === 0) return addDaysKey(key, 1);
  return addDaysKey(key, 1 - wd);
}

export function timeOptions(dayStart: string, dayEnd: string, step = 30): string[] {
  const out: string[] = [];
  for (let m = toMinutes(dayStart); m <= toMinutes(dayEnd); m += step) out.push(fromMinutes(m));
  return out;
}
