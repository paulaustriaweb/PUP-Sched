"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarSearch, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, SelectField, TimeSelect } from "@/components/common/fields";
import { PageHeader, PageSkeleton } from "@/components/common/page-header";
import { DayBar } from "@/components/schedule/day-bar";
import { FeatureIcons } from "@/components/schedule/room-card";
import { Legend } from "@/components/schedule/timetable-grid";
import { useDb, useNow } from "@/hooks/use-db";
import { useSession } from "@/security/session";
import { suggestRooms } from "@/lib/engine/suggestions";
import { occupanciesOn } from "@/lib/engine/occupancy";
import { ROOM_TYPE_LABEL, FEATURE_OPTIONS } from "@/services/roomService";
import { fmtDate, fmtRange, fromMinutes, toMinutes, weekdayOf } from "@/lib/time";
import { cn } from "@/lib/utils";

export default function RoomFinderPage() {
  const db = useDb();
  const now = useNow();
  const session = useSession();
  const [date, setDate] = useState<string>("");
  const [start, setStart] = useState<string>("");
  const [end, setEnd] = useState<string>("");
  const [type, setType] = useState("all");
  const [people, setPeople] = useState("1");
  const [features, setFeatures] = useState<string[]>([]);
  const [onlyFree, setOnlyFree] = useState(true);

  // Default to the next half-hour today, 1.5 hours long.
  const d = date || now?.today || "";
  const s = start || (now ? fromMinutes(Math.min(Math.max(Math.ceil(toMinutes(now.time) / 30) * 30, 420), 1170)) : "07:00");
  const e = end || fromMinutes(Math.min(toMinutes(s) + 90, 1260));

  const list = useMemo(() => {
    if (!db || !d) return [];
    return suggestRooms(db, { date: d, start: s, end: e, attendees: Number(people) || 1, purpose: "other", features });
  }, [db, d, s, e, people, features]);
  const occ = useMemo(() => (db && d ? occupanciesOn(db, d, { includeReleased: true, includePending: true }) : []), [db, d]);

  if (!db || !now) return <PageSkeleton />;
  const { dayStart, dayEnd } = db.settings;
  const shown = list.filter((x) => (type === "all" || x.room.type === type) && (!onlyFree || x.available));
  const canReserve = session && (session.role === "faculty" || session.role === "admin");
  const badRange = toMinutes(e) <= toMinutes(s);

  return (
    <div>
      <PageHeader
        title="Find a room"
        description="Pick a date and time to see which rooms are free. Regular classes, approved reservations and holidays are already counted."
      />

      <div className="mb-5 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-6">
        <Field label="Date" htmlFor="f-date" className="lg:col-span-2">
          <Input id="f-date" type="date" value={d} min={now.today} onChange={(ev) => setDate(ev.target.value)} />
        </Field>
        <Field label="From" htmlFor="f-start">
          <TimeSelect id="f-start" value={s} onChange={setStart} from={dayStart} to={fromMinutes(toMinutes(dayEnd) - 30)} />
        </Field>
        <Field label="To" htmlFor="f-end" error={badRange ? "Must be after start" : undefined}>
          <TimeSelect id="f-end" value={e} onChange={setEnd} from={fromMinutes(toMinutes(dayStart) + 30)} to={dayEnd} />
        </Field>
        <Field label="People" htmlFor="f-people">
          <Input id="f-people" type="number" min={1} value={people} onChange={(ev) => setPeople(ev.target.value)} />
        </Field>
        <Field label="Room type" htmlFor="f-type">
          <SelectField
            id="f-type"
            value={type}
            onChange={setType}
            options={[{ value: "all", label: "Any type" }, ...Object.entries(ROOM_TYPE_LABEL).map(([value, label]) => ({ value, label }))]}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2 lg:col-span-6">
          <span className="mr-1 text-sm text-muted-foreground">Needs:</span>
          {FEATURE_OPTIONS.slice(0, 6).map((f) => {
            const on = features.includes(f);
            return (
              <Button
                key={f}
                size="xs"
                variant={on ? "default" : "outline"}
                aria-pressed={on}
                onClick={() => setFeatures(on ? features.filter((x) => x !== f) : [...features, f])}
                className="capitalize"
              >
                {f}
              </Button>
            );
          })}
          <label className="ml-auto flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={onlyFree} onChange={(ev) => setOnlyFree(ev.target.checked)} />
            Only show free rooms
          </label>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          <span className="font-medium">{shown.filter((x) => x.available).length} free</span>{" "}
          <span className="text-muted-foreground">
            on {fmtDate(d)} · {badRange ? "—" : fmtRange(s, e)}
          </span>
        </p>
        <Legend kinds={["class", "reservation", "pending", "released", "block"]} />
      </div>

      {weekdayOf(d) === 0 && (
        <p className="mb-3 rounded-lg bg-muted p-3 text-sm">No classes on Sundays — the campus is closed.</p>
      )}

      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {shown.length === 0 && (
          <li className="flex flex-col items-center gap-1 p-10 text-center text-sm text-muted-foreground">
            <CalendarSearch className="size-8" />
            No rooms match. Try a different time or turn off “Only show free rooms”.
          </li>
        )}
        {shown.map((x) => (
          <li key={x.room.id} className="grid gap-3 p-4 md:grid-cols-[220px_1fr_auto] md:items-center">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={cn("grid size-5 place-items-center rounded-full", x.available ? "bg-vacant-bg text-vacant" : "bg-class-bg text-class")}
                  aria-label={x.available ? "Free" : "Not free"}
                >
                  {x.available ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                </span>
                <Link href={`/rooms/${x.room.id}`} className="font-medium hover:underline">
                  {x.room.name}
                </Link>
              </div>
              <p className="mt-0.5 flex items-center gap-2 pl-7 text-xs text-muted-foreground">
                Floor {x.room.floor} · {x.room.capacity} seats <FeatureIcons features={x.room.features} />
              </p>
              {!x.available && <p className="mt-1 pl-7 text-xs text-class">{x.conflicts[0] ?? "Under maintenance"}</p>}
            </div>
            <DayBar
              occupancies={occ.filter((o) => o.roomId === x.room.id)}
              dayStart={dayStart}
              dayEnd={dayEnd}
              selection={badRange ? undefined : { start: s, end: e, ok: x.available }}
              nowTime={d === now.today ? now.time : undefined}
              showHours
            />
            <div className="flex gap-2 md:justify-end">
              <Button asChild variant="ghost" size="sm">
                <Link href={`/rooms/${x.room.id}`}>Schedule</Link>
              </Button>
              {canReserve && x.available && !badRange && (
                <Button asChild size="sm">
                  <Link href={`/faculty/reserve?room=${x.room.id}&date=${d}&start=${s}&end=${e}&attendees=${people}`}>Reserve</Link>
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!session && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Faculty can reserve free rooms after{" "}
          <Link href="/login?next=/rooms" className="text-primary underline underline-offset-2">
            logging in
          </Link>
          . Students: tell your professor which room is free.
        </p>
      )}
    </div>
  );
}
