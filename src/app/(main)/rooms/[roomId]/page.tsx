"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, CalendarPlus, DoorClosed, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageSkeleton, EmptyState } from "@/components/common/page-header";
import { StatusBadge } from "@/components/schedule/status";
import { statusLine } from "@/components/schedule/room-card";
import { TimetableGrid, Legend, KIND_STYLE } from "@/components/schedule/timetable-grid";
import { WeekNav } from "@/components/schedule/week-nav";
import { useDb, useNow } from "@/hooks/use-db";
import { useSession } from "@/security/session";
import { roomsWithStatus, weekDates, weekEvents } from "@/services/views";
import { ROOM_TYPE_LABEL } from "@/services/roomService";
import { fmtRange, fmtDate } from "@/lib/time";
import { cn } from "@/lib/utils";

export default function RoomDetailPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const db = useDb();
  const now = useNow();
  const session = useSession();
  const [week, setWeek] = useState<string>("");

  const anchor = week || now?.today || "";
  const events = useMemo(() => (db && anchor ? weekEvents(db, anchor, { roomId }, true) : []), [db, anchor, roomId]);
  if (!db || !now) return <PageSkeleton />;

  const view = roomsWithStatus(db, now.today, now.time).find((v) => v.room.id === roomId);
  if (!view)
    return (
      <EmptyState icon={DoorClosed} title="Room not found">
        <Link href="/rooms" className="text-primary underline">Back to the room finder</Link>
      </EmptyState>
    );
  const { room } = view;
  const canReserve = session && (session.role === "faculty" || session.role === "admin");

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href="/rooms">
          <ArrowLeft /> All rooms
        </Link>
      </Button>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{room.name}</h1>
            <StatusBadge state={view.status.state} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {db.buildings.find((b) => b.id === room.buildingId)?.name} · Floor {room.floor} · {ROOM_TYPE_LABEL[room.type]} ·{" "}
            <Users className="inline size-3.5" /> {room.capacity} seats
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {room.features.map((f) => (
              <Badge key={f} variant="secondary" className="capitalize">
                {f}
              </Badge>
            ))}
          </div>
        </div>
        {canReserve && room.status === "available" && (
          <Button asChild>
            <Link href={`/faculty/reserve?room=${room.id}`}>
              <CalendarPlus /> Reserve this room
            </Link>
          </Button>
        )}
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-[320px_1fr]">
        <section className="rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Today</h2>
          <p className="text-sm text-muted-foreground">{fmtDate(now.today, "EEEE, MMM d")}</p>
          <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm font-medium">{statusLine(view)}</p>
          <ol className="mt-3 space-y-2">
            {view.day.length === 0 && <li className="text-sm text-muted-foreground">Nothing scheduled today.</li>}
            {view.day.map((o) => (
              <li key={`${o.kind}-${o.refId}`} className={cn("rounded-md px-2.5 py-2 text-sm", KIND_STYLE[o.kind])}>
                <p className="font-medium">{o.title}</p>
                <p className="text-xs opacity-80">
                  {fmtRange(o.start, o.end)} {o.subtitle ? `· ${o.subtitle}` : ""}
                </p>
              </li>
            ))}
          </ol>
        </section>
        <section className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Weekly schedule</h2>
            <WeekNav value={anchor} onChange={setWeek} today={now.today} />
          </div>
          <TimetableGrid
            events={events}
            dayStart={db.settings.dayStart}
            dayEnd={db.settings.dayEnd}
            dates={weekDates(anchor)}
            today={now.today}
            nowTime={now.time}
          />
          <div className="mt-3">
            <Legend />
          </div>
        </section>
      </div>
    </div>
  );
}
