"use client";

import Link from "next/link";
import { useMemo } from "react";
import { CalendarPlus, CheckCircle2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, PageSkeleton, EmptyState } from "@/components/common/page-header";
import { ReservationBadge } from "@/components/schedule/status";
import { ReleaseDialog } from "@/components/schedule/release-dialog";
import { EndEarlyButton } from "@/components/schedule/end-early-button";
import { TimetableGrid, Legend } from "@/components/schedule/timetable-grid";
import { statusLine } from "@/components/schedule/room-card";
import { useDb, useNow } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { useSession } from "@/security/session";
import { checkIn } from "@/services/reservationService";
import { undoRelease } from "@/services/classScheduleService";
import { roomsWithStatus, weekDates, weekEvents } from "@/services/views";
import { lookup } from "@/lib/lookup";
import { fmtDate, fmtRange, fmtTime, toMinutes, weekdayOf } from "@/lib/time";
import { PURPOSE_LABEL } from "@/lib/engine/conflicts";
import { canEndEarly } from "@/lib/engine/lifecycle";
import { cn } from "@/lib/utils";

export default function FacultyHomePage() {
  const db = useDb();
  const now = useNow();
  const session = useSession();
  const doCheckIn = useAction(checkIn, { success: "Checked in. Enjoy the room!" });
  const undo = useAction(undoRelease, { success: "Class restored for that date." });
  const me = session?.userId ?? "";

  const events = useMemo(() => (db && now ? weekEvents(db, now.today, { facultyId: me }) : []), [db, now, me]);
  if (!db || !now || !session) return <PageSkeleton />;

  const L = lookup(db);
  const t = toMinutes(now.time);
  const todays = db.classes
    .filter((c) => c.facultyId === me && c.day === weekdayOf(now.today))
    .sort((a, b) => a.start.localeCompare(b.start));
  const myRes = db.reservations
    .filter((r) => r.requesterId === me && r.date >= now.today && ["approved", "pending"].includes(r.status))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const todaysRes = myRes.filter((r) => r.date === now.today);
  // Classes and today's reservations together, in time order.
  const agenda = [
    ...todays.map((c) => ({ kind: "class" as const, start: c.start, c })),
    ...todaysRes.map((r) => ({ kind: "reservation" as const, start: r.start, r })),
  ].sort((a, b) => a.start.localeCompare(b.start));
  const canCheckIn = (r: (typeof myRes)[number]) =>
    r.status === "approved" &&
    !r.checkedInAt &&
    r.date === now.today &&
    t >= toMinutes(r.start) - db.settings.checkInGraceMinutes &&
    t < toMinutes(r.end);
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : word.endsWith("s") ? "es" : "s"}`;
  const summary =
    agenda.length === 0
      ? "Nothing scheduled today"
      : [todays.length && plural(todays.length, "class"), todaysRes.length && plural(todaysRes.length, "reservation")]
          .filter(Boolean)
          .join(" · ") + " today";
  const vacant = roomsWithStatus(db, now.today, now.time)
    .filter((v) => v.status.state === "vacant" || v.status.state === "released")
    .slice(0, 4);
  const firstName = session.name.replace(/^Prof\.\s*/, "").split(" ")[0];

  return (
    <div>
      <PageHeader
        title={`Good ${t < 720 ? "morning" : t < 1080 ? "afternoon" : "evening"}, ${session.role === "admin" ? "Scheduling Office" : `Prof. ${firstName}`}`}
        description={`${fmtDate(now.today, "EEEE, MMMM d")} · ${summary}`}
        actions={
          <Button asChild>
            <Link href="/faculty/reserve">
              <CalendarPlus /> Reserve a room
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border bg-card p-4 lg:col-span-2">
          <h2 className="font-semibold">My schedule today</h2>
          {agenda.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No classes or reservations today.</p>
          ) : (
            <ul className="mt-3 divide-y">
              {agenda.map((item) => {
                if (item.kind === "reservation") {
                  const r = item.r;
                  const state = t >= toMinutes(r.end) ? "done" : t >= toMinutes(r.start) ? "now" : "later";
                  return (
                    <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                      <TimeCell start={r.start} end={r.end} done={state === "done"} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          {r.title}
                          <KindTag kind="reservation" />
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {PURPOSE_LABEL[r.purpose]} ·{" "}
                          <Link className="underline-offset-2 hover:underline" href={`/rooms/${r.roomId}`}>
                            {L.rooms.get(r.roomId)?.name}
                          </Link>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {r.status === "pending" ? (
                          <ReservationBadge status={r.status} />
                        ) : state === "done" ? (
                          <span className="text-xs text-muted-foreground">Done</span>
                        ) : (
                          state === "now" && <span className="rounded-full bg-reserved-bg px-2 py-0.5 text-xs font-medium text-reserved">Ongoing</span>
                        )}
                        {r.checkedInAt && state !== "done" && (
                          <span className="inline-flex items-center gap-1 text-xs text-vacant">
                            <CheckCircle2 className="size-3.5" /> Checked in
                          </span>
                        )}
                        {canCheckIn(r) && (
                          <Button size="sm" disabled={doCheckIn.pending} onClick={() => doCheckIn.run(r.id)}>
                            Check in
                          </Button>
                        )}
                        {canEndEarly(r, now.today, now.time) && (
                          <EndEarlyButton r={r} roomName={L.rooms.get(r.roomId)?.name} nowTime={now.time} />
                        )}
                      </div>
                    </li>
                  );
                }
                const c = item.c;
                const ex = db.classExceptions.find((e) => e.classScheduleId === c.id && e.date === now.today);
                const state = t >= toMinutes(c.end) ? "done" : t >= toMinutes(c.start) ? "now" : "later";
                const sec = L.sections.get(c.sectionId);
                const sub = L.subjects.get(c.subjectId);
                const room = L.rooms.get(c.roomId);
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                    <TimeCell start={c.start} end={c.end} done={state === "done"} />
                    <div className={cn("min-w-0 flex-1", ex && "line-through decoration-1 opacity-70")}>
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {sub?.code} · {sec?.label}
                        <KindTag kind="class" />
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {sub?.title} ·{" "}
                        <Link className="underline-offset-2 hover:underline" href={`/rooms/${c.roomId}`}>
                          {room?.name}
                        </Link>
                      </p>
                    </div>
                    {ex ? (
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-released-bg px-2 py-0.5 text-xs font-medium text-released">Released</span>
                        <Button size="sm" variant="ghost" disabled={undo.pending} onClick={() => undo.run(ex.id)}>
                          <Undo2 /> Undo
                        </Button>
                      </div>
                    ) : state === "done" ? (
                      <span className="text-xs text-muted-foreground">Done</span>
                    ) : (
                      <div className="flex items-center gap-2">
                        {state === "now" && <span className="rounded-full bg-class-bg px-2 py-0.5 text-xs font-medium text-class">Ongoing</span>}
                        <ReleaseDialog
                          cls={c}
                          label={`${sub?.code} · ${sec?.label} in ${room?.code}`}
                          today={now.today}
                          nowTime={now.time}
                          defaultDate={now.today}
                          trigger={
                            <Button size="sm" variant="outline">
                              Not holding class
                            </Button>
                          }
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-xl border bg-card p-4">
          <h2 className="font-semibold">
            Free right now
          </h2>
          <ul className="mt-3 space-y-2">
            {vacant.length === 0 && <li className="text-sm text-muted-foreground">No free rooms at the moment.</li>}
            {vacant.map((v) => (
              <li key={v.room.id}>
                <Link
                  href={`/faculty/reserve?room=${v.room.id}&date=${now.today}`}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm hover:border-primary/40"
                >
                  <span>
                    <span className="font-medium">{v.room.name}</span>
                    <span className="block text-xs text-muted-foreground">{statusLine(v)}</span>
                  </span>
                  <span className="text-xs text-primary">Reserve</span>
                </Link>
              </li>
            ))}
          </ul>
          <Button asChild variant="link" size="sm" className="mt-1 px-0">
            <Link href="/">See all vacant rooms</Link>
          </Button>
        </section>
      </div>

      <section className="mt-4 rounded-xl border bg-card p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">My upcoming reservations</h2>
          <Button asChild variant="ghost" size="sm">
            <Link href="/faculty/reservations">View all</Link>
          </Button>
        </div>
        {myRes.length === 0 ? (
          <EmptyState icon={CalendarPlus} title="No upcoming reservations">
            Need a room for a make-up class or consultation? <Link href="/faculty/reserve" className="text-primary underline">Reserve one</Link>.
          </EmptyState>
        ) : (
          <ul className="mt-2 grid gap-2 md:grid-cols-2">
            {myRes.slice(0, 6).map((r) => {
              return (
                <li key={r.id} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {L.rooms.get(r.roomId)?.name} · {fmtDate(r.date, "EEE, MMM d")} · {fmtRange(r.start, r.end)}
                    </p>
                    <p className="text-xs text-muted-foreground">{PURPOSE_LABEL[r.purpose]}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <ReservationBadge status={r.status} />
                    {r.checkedInAt && (
                      <span className="inline-flex items-center gap-1 text-xs text-vacant">
                        <CheckCircle2 className="size-3.5" /> Checked in
                      </span>
                    )}
                    {canCheckIn(r) && (
                      <Button size="xs" disabled={doCheckIn.pending} onClick={() => doCheckIn.run(r.id)}>
                        Check in
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-4">
        <h2 className="mb-3 font-semibold">My week</h2>
        <TimetableGrid
          events={events}
          dayStart={db.settings.dayStart}
          dayEnd={db.settings.dayEnd}
          dates={weekDates(now.today)}
          today={now.today}
          nowTime={now.time}
        />
        <div className="mt-3">
          <Legend kinds={["class", "reservation", "released", "block"]} />
        </div>
      </section>
    </div>
  );
}

function KindTag({ kind }: { kind: "class" | "reservation" }) {
  return (
    <span
      className={cn(
        "rounded-md border-l-[3px] px-1.5 py-px text-[11px] font-medium",
        kind === "class" ? "border-class bg-class-bg text-class" : "border-reserved bg-reserved-bg text-reserved",
      )}
    >
      {kind === "class" ? "Class" : "Reservation"}
    </span>
  );
}

function TimeCell({ start, end, done }: { start: string; end: string; done: boolean }) {
  return (
    <div className={cn("w-20 shrink-0 text-sm leading-tight tabular", done && "text-muted-foreground")}>
      <p className="font-medium">{fmtTime(start)}</p>
      <p className="text-xs text-muted-foreground">to {fmtTime(end)}</p>
    </div>
  );
}
