"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarPlus, CheckCircle2, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { PageHeader, PageSkeleton, EmptyState } from "@/components/common/page-header";
import { ReservationBadge } from "@/components/schedule/status";
import { EndEarlyButton } from "@/components/schedule/end-early-button";
import { useDb, useNow } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { useSession } from "@/security/session";
import { cancelReservation, checkIn } from "@/services/reservationService";
import { PURPOSE_LABEL } from "@/lib/engine/conflicts";
import { canCancel, canEndEarly } from "@/lib/engine/lifecycle";
import { fmtDate, fmtRange, fmtTime, toMinutes } from "@/lib/time";

export default function MyReservationsPage() {
  const db = useDb();
  const now = useNow();
  const session = useSession();
  const [tab, setTab] = useState("upcoming");
  const cancel = useAction(cancelReservation, { success: "Reservation cancelled. The room is free again." });
  const doCheckIn = useAction(checkIn, { success: "Checked in." });
  if (!db || !now || !session) return <PageSkeleton />;

  const t = toMinutes(now.time);
  const mine = db.reservations
    .filter((r) => r.requesterId === session.userId)
    .sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  const isUpcoming = (r: (typeof mine)[number]) =>
    ["pending", "approved"].includes(r.status) && (r.date > now.today || (r.date === now.today && toMinutes(r.end) > t));
  const list = (tab === "upcoming" ? mine.filter(isUpcoming).reverse() : mine.filter((r) => !isUpcoming(r)));
  const rooms = new Map(db.rooms.map((r) => [r.id, r]));

  return (
    <div>
      <PageHeader
        title="My reservations"
        description="Requests go to the scheduling office. You'll get a notification when they're approved or declined."
        actions={
          <Button asChild>
            <Link href="/faculty/reserve">
              <CalendarPlus /> New reservation
            </Link>
          </Button>
        }
      />
      <Tabs value={tab} onValueChange={setTab} className="mb-4">
        <TabsList>
          <TabsTrigger value="upcoming">Upcoming ({mine.filter(isUpcoming).length})</TabsTrigger>
          <TabsTrigger value="history">Past & closed</TabsTrigger>
        </TabsList>
      </Tabs>

      {list.length === 0 ? (
        <EmptyState icon={ListChecks} title={tab === "upcoming" ? "No upcoming reservations" : "Nothing here yet"}>
          {tab === "upcoming" && (
            <Link href="/faculty/reserve" className="text-primary underline">
              Reserve a room
            </Link>
          )}
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {list.map((r) => {
            const room = rooms.get(r.roomId);
            const canCheckIn =
              r.status === "approved" && !r.checkedInAt && r.date === now.today && t >= toMinutes(r.start) - 15 && t < toMinutes(r.end);
            return (
              <li key={r.id} className="flex flex-wrap items-start gap-4 rounded-xl border bg-card p-4">
                <div className="w-20 shrink-0 rounded-lg bg-muted py-2 text-center">
                  <p className="text-xs text-muted-foreground uppercase">{fmtDate(r.date, "EEE")}</p>
                  <p className="text-xl font-semibold tabular">{fmtDate(r.date, "d")}</p>
                  <p className="text-xs text-muted-foreground">{fmtDate(r.date, "MMM")}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{r.title}</p>
                    <ReservationBadge status={r.status} />
                    {r.checkedInAt && (
                      <span className="inline-flex items-center gap-1 text-xs text-vacant">
                        <CheckCircle2 className="size-3.5" /> Checked in
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    <Link href={`/rooms/${r.roomId}`} className="hover:underline">
                      {room?.name ?? "Room removed"}
                    </Link>{" "}
                    · {fmtRange(r.start, r.end)} · {PURPOSE_LABEL[r.purpose]} · {r.attendees} people
                  </p>
                  {r.bookedEnd && (
                    <p className="mt-0.5 text-xs text-muted-foreground">Finished early · booked until {fmtTime(r.bookedEnd)}</p>
                  )}
                  {r.decisionNote && (
                    <p className="mt-1.5 rounded-md bg-muted px-2.5 py-1.5 text-sm">
                      <span className="font-medium">Office note:</span> {r.decisionNote}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  {canCheckIn && (
                    <Button size="sm" disabled={doCheckIn.pending} onClick={() => doCheckIn.run(r.id)}>
                      Check in
                    </Button>
                  )}
                  {canEndEarly(r, now.today, now.time) && <EndEarlyButton r={r} roomName={room?.name} nowTime={now.time} />}
                  {canCancel(r, now.today, now.time) && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline">
                          Cancel
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Cancel this reservation?</AlertDialogTitle>
                          <AlertDialogDescription>
                            “{r.title}” in {room?.name} on {fmtDate(r.date)}, {fmtRange(r.start, r.end)}. The room becomes free for others.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Keep it</AlertDialogCancel>
                          <AlertDialogAction onClick={() => cancel.run(r.id)}>Cancel reservation</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
