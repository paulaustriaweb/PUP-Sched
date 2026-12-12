"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Check, CircleAlert, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, TimeSelect } from "@/components/common/fields";
import { PageHeader, PageSkeleton } from "@/components/common/page-header";
import { DayBar, DayBarLegend } from "@/components/schedule/day-bar";
import { FeatureIcons } from "@/components/schedule/room-card";
import { useDb, useNow } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { useSession } from "@/security/session";
import { createReservation } from "@/services/reservationService";
import { suggestRooms } from "@/lib/engine/suggestions";
import { checkReservation, checkTiming, PURPOSE_LABEL } from "@/lib/engine/conflicts";
import { occupanciesOn } from "@/lib/engine/occupancy";
import { addDaysKey, fmtDate, fmtRange, fromMinutes, toMinutes, weekdayOf } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ReservationPurpose } from "@/types/domain";

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="mb-4 flex items-center gap-2 font-semibold">
        <span
          className={cn(
            "grid size-6 place-items-center rounded-full text-xs",
            done ? "bg-vacant text-white" : "bg-primary text-primary-foreground",
          )}
        >
          {done ? <Check className="size-3.5" /> : n}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function ReserveWizard() {
  const db = useDb();
  const now = useNow();
  const session = useSession();
  const router = useRouter();
  const params = useSearchParams();

  const [date, setDate] = useState(params.get("date") ?? "");
  const [start, setStart] = useState(params.get("start") ?? "");
  const [end, setEnd] = useState(params.get("end") ?? "");
  const [attendees, setAttendees] = useState(params.get("attendees") ?? "30");
  const [purpose, setPurpose] = useState<ReservationPurpose>("makeup");
  const [roomId, setRoomId] = useState(params.get("room") ?? "");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [showAll, setShowAll] = useState(false);

  const action = useAction(createReservation, {
    success: (r) => (r.status === "approved" ? "Reserved! The room is yours." : "Request sent to the scheduling office."),
    onSuccess: () => router.push("/faculty/reservations"),
  });

  // Defaults: next class day, next half hour, 1.5 hours.
  let d = date;
  if (!d && now) d = weekdayOf(now.today) === 0 ? addDaysKey(now.today, 1) : now.today;
  const s =
    start ||
    (now && d === now.today
      ? fromMinutes(Math.min(Math.max(Math.ceil(toMinutes(now.time) / 30) * 30, 420), 1170))
      : "08:00");
  const e = end || fromMinutes(Math.min(toMinutes(s) + 90, 1260));
  const people = Number(attendees) || 0;

  const list = useMemo(
    () =>
      db && d
        ? suggestRooms(db, { date: d, start: s, end: e, attendees: Math.max(people, 1), purpose, requesterId: session?.userId })
        : [],
    [db, d, s, e, people, purpose, session?.userId],
  );
  const occ = useMemo(() => (db && d ? occupanciesOn(db, d, { includePending: true, includeReleased: true }) : []), [db, d]);

  if (!db || !now || !session) return <PageSkeleton />;
  const { dayStart, dayEnd } = db.settings;
  const room = db.rooms.find((r) => r.id === roomId);
  const check = room
    ? checkReservation(
        db,
        { roomId, requesterId: session.userId, date: d, start: s, end: e, attendees: people, purpose },
        { today: now.today, nowTime: now.time },
      )
    : null;
  // Date/time problems (too long, Sunday, past, holiday…) are shown before any room is picked.
  const timing = d ? checkTiming(db, { date: d, start: s, end: e }, { today: now.today, nowTime: now.time }) : [];
  const timeOk = timing.length === 0;
  const available = timeOk ? list.filter((x) => x.available) : [];
  const picked = list.find((x) => x.room.id === roomId);
  const base = showAll ? list : available.slice(0, 6);
  // Keep a pre-selected room (e.g. from "Reserve this room") at the top of the list.
  const shown = picked && !base.includes(picked) ? [picked, ...base] : base;
  const ownBusy =
    toMinutes(e) > toMinutes(s)
      ? occ.filter(
          (o) =>
            o.personId === session.userId &&
            (o.kind === "class" || o.kind === "reservation") &&
            toMinutes(o.start) < toMinutes(e) &&
            toMinutes(s) < toMinutes(o.end),
        )
      : [];
  const selectedListed = shown.some((x) => x.room.id === roomId);
  const ready = !!room && !!check && check.errors.length === 0 && title.trim().length >= 3;
  const autoApprove = session.role === "admin" || (db.settings.autoApproveMakeup && purpose === "makeup");

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Reserve a room"
        description="Regular classes always have priority, so you'll only be offered slots that are actually free."
      />
      <div className="space-y-4">
        <Step n={1} title="When and what for?" done={!!d && timeOk}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Date" htmlFor="r-date" className="lg:col-span-2">
              <Input
                id="r-date"
                type="date"
                value={d}
                min={now.today}
                max={addDaysKey(now.today, db.settings.advanceBookingDays)}
                onChange={(ev) => setDate(ev.target.value)}
              />
            </Field>
            <Field label="From" htmlFor="r-start">
              <TimeSelect id="r-start" value={s} onChange={setStart} from={dayStart} to={fromMinutes(toMinutes(dayEnd) - 30)} />
            </Field>
            <Field label="To" htmlFor="r-end">
              <TimeSelect id="r-end" value={e} onChange={setEnd} from={fromMinutes(toMinutes(dayStart) + 30)} to={dayEnd} />
            </Field>
            <Field label="People" htmlFor="r-people">
              <Input id="r-people" type="number" min={1} value={attendees} onChange={(ev) => setAttendees(ev.target.value)} />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Purpose">
            {(Object.keys(PURPOSE_LABEL) as ReservationPurpose[]).map((p) => (
              <Button
                key={p}
                size="sm"
                role="radio"
                aria-checked={purpose === p}
                variant={purpose === p ? "default" : "outline"}
                onClick={() => setPurpose(p)}
              >
                {PURPOSE_LABEL[p]}
              </Button>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {fmtDate(d)} · {toMinutes(e) > toMinutes(s) ? fmtRange(s, e) : "choose an end time after the start"}
          </p>
          {!timeOk && (
            <div className="mt-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
              {timing.map((msg) => (
                <p key={msg} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {msg}
                </p>
              ))}
            </div>
          )}
          {ownBusy.length > 0 && (
            <p className="mt-2 flex items-start gap-1.5 rounded-md bg-pending-bg px-3 py-2 text-sm text-pending" role="status">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              You already have {ownBusy[0].kind === "class" ? "a class" : "a reservation"} then: {ownBusy[0].title} (
              {fmtRange(ownBusy[0].start, ownBusy[0].end)}). Pick another time.
            </p>
          )}
        </Step>

        <Step n={2} title="Pick a room" done={!!room && !!check && check.errors.length === 0}>
          {!timeOk ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Fix the date and time above to see which rooms are free.
            </p>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <Sparkles className="size-4 text-gold" />
                  {available.length} free room{available.length === 1 ? "" : "s"}, best matches first
                </p>
                <Button variant="ghost" size="sm" onClick={() => setShowAll(!showAll)}>
                  {showAll ? "Show free rooms only" : "Show all rooms"}
                </Button>
              </div>
              <DayBarLegend selection className="mb-3" />
              <div className="grid gap-2" role="radiogroup" aria-label="Room">
                {shown.map((x) => (
                  <button
                    key={x.room.id}
                    type="button"
                    role="radio"
                    aria-checked={roomId === x.room.id}
                    onClick={() => setRoomId(x.room.id)}
                    className={cn(
                      "grid gap-2 rounded-lg border p-3 text-left transition md:grid-cols-[230px_1fr] md:items-center",
                      roomId === x.room.id ? "border-primary bg-primary/[0.04] ring-1 ring-primary" : "hover:border-primary/40",
                      !x.available && "opacity-70",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-medium">
                        {x.room.name}
                        {x.available ? (
                          <span className="rounded-full bg-vacant-bg px-1.5 text-[11px] text-vacant">Free</span>
                        ) : (
                          <span className="rounded-full bg-class-bg px-1.5 text-[11px] text-class">Not free</span>
                        )}
                      </span>
                      <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        Floor {x.room.floor} · {x.room.capacity} seats <FeatureIcons features={x.room.features} />
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {x.available ? x.reasons.slice(0, 2).join(" · ") : x.conflicts[0] ?? "Under maintenance"}
                      </span>
                    </span>
                    <DayBar
                      occupancies={occ.filter((o) => o.roomId === x.room.id)}
                      dayStart={dayStart}
                      dayEnd={dayEnd}
                      selection={toMinutes(e) > toMinutes(s) ? { start: s, end: e, ok: x.available } : undefined}
                      showHours
                    />
                  </button>
                ))}
                {room && !selectedListed && !picked && (
                  <p className="rounded-lg bg-muted px-3 py-2 text-sm">
                    Selected: <span className="font-medium">{room.name}</span>
                  </p>
                )}
                {shown.length === 0 && (
                  <p className="rounded-lg bg-muted p-4 text-center text-sm text-muted-foreground">
                    No room is free for that time. Try another time, or <button className="underline" onClick={() => setShowAll(true)}>see all rooms</button>.
                  </p>
                )}
              </div>
            </>
          )}
        </Step>

        <Step n={3} title="Details" done={ready}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title" htmlFor="r-title" hint="Shown on the room schedule, e.g. “Make-up class: Networking 1”">
              <Input id="r-title" value={title} maxLength={80} onChange={(ev) => setTitle(ev.target.value)} />
            </Field>
            <Field label="Notes for the scheduling office (optional)" htmlFor="r-notes">
              <Textarea id="r-notes" value={notes} maxLength={300} onChange={(ev) => setNotes(ev.target.value)} rows={2} />
            </Field>
          </div>

          {check && check.errors.length > 0 && (
            <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
              <p className="flex items-center gap-1.5 font-medium">
                <CircleAlert className="size-4" /> This can&apos;t be reserved yet
              </p>
              <ul className="mt-1 list-inside list-disc">
                {check.errors.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          )}
          {check && check.warnings.length > 0 && (
            <div className="mt-4 rounded-lg border border-pending/30 bg-pending-bg p-3 text-sm text-pending">
              {check.warnings.map((x) => (
                <p key={x} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {x}
                </p>
              ))}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-sm text-muted-foreground">
              {room ? (
                <>
                  <span className="font-medium text-foreground">{room.name}</span> · {fmtDate(d, "EEE, MMM d")} · {fmtRange(s, e)} ·{" "}
                  {autoApprove ? "confirmed right away" : "needs approval by the scheduling office"}
                </>
              ) : (
                "Choose a room to continue."
              )}
            </p>
            <div className="flex gap-2">
              <Button asChild variant="ghost">
                <Link href="/faculty">Cancel</Link>
              </Button>
              <Button
                disabled={!ready || action.pending}
                onClick={() =>
                  action.run({ roomId, date: d, start: s, end: e, purpose, title, attendees: people, notes: notes || undefined })
                }
              >
                {action.pending && <Loader2 className="animate-spin" />}
                {autoApprove ? "Reserve room" : "Send request"}
              </Button>
            </div>
          </div>
        </Step>
      </div>
    </div>
  );
}

export default function ReservePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReserveWizard />
    </Suspense>
  );
}
