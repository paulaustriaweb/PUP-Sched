"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Ban, CalendarCheck, CircleDot, DoorOpen, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageSkeleton, StatCard, EmptyState } from "@/components/common/page-header";
import { RoomCard } from "@/components/schedule/room-card";
import { useDb, useNow } from "@/hooks/use-db";
import { useSession } from "@/security/session";
import { roomsWithStatus, type RoomView } from "@/services/views";
import { fmtDate, fmtTime, toMinutes, fromMinutes } from "@/lib/time";
import { cn } from "@/lib/utils";

const TYPE_FILTERS = [
  { id: "all", label: "All rooms" },
  { id: "lecture", label: "Lecture rooms" },
  { id: "lab", label: "Labs" },
  { id: "big", label: "Big rooms (80+)" },
] as const;

function freeMinutes(v: RoomView, now: string, dayEnd: string) {
  return toMinutes(v.status.nextBusyAt ?? dayEnd) - toMinutes(now);
}

export default function VacantNowPage() {
  const db = useDb();
  const now = useNow();
  const session = useSession();
  const [floor, setFloor] = useState<number | "all">("all");
  const [type, setType] = useState<(typeof TYPE_FILTERS)[number]["id"]>("all");
  const [q, setQ] = useState("");

  const views = useMemo(() => (db && now ? roomsWithStatus(db, now.today, now.time) : []), [db, now]);
  if (!db || !now) return <PageSkeleton />;

  const { dayStart, dayEnd } = db.settings;
  const floors = Array.from(new Set(db.rooms.map((r) => r.floor))).sort();
  const filtered = views.filter(
    (v) =>
      (floor === "all" || v.room.floor === floor) &&
      (type === "all" ||
        (type === "lecture" && v.room.type === "lecture") ||
        (type === "lab" && (v.room.type === "computer_lab" || v.room.type === "science_lab")) ||
        (type === "big" && v.room.capacity >= 80)) &&
      (!q || `${v.room.code} ${v.room.name}`.toLowerCase().includes(q.toLowerCase())),
  );
  const vacant = filtered
    .filter((v) => v.status.state === "vacant" || v.status.state === "released")
    .sort((a, b) => freeMinutes(b, now.time, dayEnd) - freeMinutes(a, now.time, dayEnd));
  const busy = filtered.filter((v) => !(v.status.state === "vacant" || v.status.state === "released"));
  const count = (states: string[]) => views.filter((v) => states.includes(v.status.state)).length;
  const closed = toMinutes(now.time) < toMinutes(dayStart) || toMinutes(now.time) >= toMinutes(dayEnd);
  const canReserve = session && (session.role === "faculty" || session.role === "admin");
  const slotStart = fromMinutes(Math.ceil(toMinutes(now.time) / 30) * 30);

  return (
    <div>
      <section className="relative mb-6 overflow-hidden rounded-2xl bg-sidebar px-5 py-6 text-sidebar-foreground sm:px-8 sm:py-8">
        <div className="absolute -top-16 -right-16 size-56 rounded-full bg-gold/15" aria-hidden />
        <div className="absolute -right-6 -bottom-24 size-48 rounded-full bg-gold/10" aria-hidden />
        <p className="text-sm text-sidebar-foreground/75">
          {fmtDate(now.today, "EEEE, MMMM d")} · {fmtTime(now.time)}
        </p>
        <h1 className="mt-1 max-w-xl text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {closed ? "The campus is closed right now." : `${count(["vacant", "released"])} rooms are free right now.`}
        </h1>
        <p className="mt-2 max-w-xl text-sm text-sidebar-foreground/80 text-pretty">
          Live room status for PUP San Juan. Regular classes always come first; faculty can reserve any slot that&apos;s free.
        </p>
        <div className="relative mt-5 flex max-w-md items-center">
          <Search className="pointer-events-none absolute left-3 size-4 text-muted-foreground" aria-hidden />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search a room, e.g. 204 or Computer Lab"
            className="h-10 border-0 bg-card pl-9 text-foreground shadow-sm"
            aria-label="Search rooms"
          />
        </div>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Vacant now" value={count(["vacant", "released"])} icon={DoorOpen} tone="vacant" hint={`${count(["released"])} released by faculty today`} />
        <StatCard label="In class" value={count(["in_class"])} icon={CircleDot} tone="class" hint="Regular schedules" />
        <StatCard label="Reserved" value={count(["reserved", "unclaimed"])} icon={CalendarCheck} tone="reserved" hint="Approved reservations" />
        <StatCard label="Unavailable" value={count(["blocked"])} icon={Ban} hint="Maintenance or events" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Room type">
          {TYPE_FILTERS.map((f) => (
            <Button key={f.id} size="sm" variant={type === f.id ? "default" : "outline"} onClick={() => setType(f.id)}>
              {f.label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 sm:ml-auto" role="group" aria-label="Floor">
          <Button size="sm" variant={floor === "all" ? "secondary" : "ghost"} onClick={() => setFloor("all")}>
            All floors
          </Button>
          {floors.map((f) => (
            <Button key={f} size="sm" variant={floor === f ? "secondary" : "ghost"} onClick={() => setFloor(f)}>
              {f === 1 ? "1st" : f === 2 ? "2nd" : f === 3 ? "3rd" : `${f}th`} floor
            </Button>
          ))}
        </div>
      </div>

      <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
        <span className="size-2.5 rounded-full bg-vacant" /> Free now
        <span className="text-sm font-normal text-muted-foreground">({vacant.length})</span>
      </h2>
      {vacant.length === 0 ? (
        <EmptyState icon={DoorOpen} title="No vacant rooms match your filters">
          Try another floor or room type, or check the <Link className="text-primary underline" href="/rooms">room finder</Link> for later today.
        </EmptyState>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {vacant.map((v) => (
            <RoomCard
              key={v.room.id}
              view={v}
              dayStart={dayStart}
              dayEnd={dayEnd}
              nowTime={now.time}
              action={
                canReserve && !closed ? (
                  <Button asChild size="sm" variant="outline" className="w-full">
                    <Link
                      href={`/faculty/reserve?room=${v.room.id}&date=${now.today}&start=${slotStart}`}
                    >
                      Reserve this room
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          ))}
        </div>
      )}

      <h2 className="mt-8 mb-3 flex items-center gap-2 text-lg font-semibold">
        <span className="size-2.5 rounded-full bg-class" /> Occupied
        <span className="text-sm font-normal text-muted-foreground">({busy.length})</span>
      </h2>
      <div className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4")}>
        {busy.map((v) => (
          <RoomCard key={v.room.id} view={v} dayStart={dayStart} dayEnd={dayEnd} nowTime={now.time} />
        ))}
      </div>
    </div>
  );
}
