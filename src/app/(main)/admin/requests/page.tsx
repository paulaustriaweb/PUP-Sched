"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Check, CheckCircle2, ClipboardCheck, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader, PageSkeleton, EmptyState } from "@/components/common/page-header";
import { ReservationBadge } from "@/components/schedule/status";
import { DayBar, DayBarLegend } from "@/components/schedule/day-bar";
import { useDb, useNow } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { approvalQueue, bumpReservation, decideReservation } from "@/services/reservationService";
import { checkReservation, PURPOSE_LABEL } from "@/lib/engine/conflicts";
import { occupanciesOn } from "@/lib/engine/occupancy";
import { lookup } from "@/lib/lookup";
import { fmtDate, fmtRange } from "@/lib/time";
import type { Reservation } from "@/types/domain";

type Pending = { r: Reservation; mode: "reject" | "bump" } | null;

const TABS = ["pending", "approved", "history"];

export default function RequestsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Requests />
    </Suspense>
  );
}

function Requests() {
  const db = useDb();
  const now = useNow();
  const params = useSearchParams();
  // Opened from a dashboard card? (?tab=approved)
  const [tab, setTab] = useState(() => {
    const t = params.get("tab");
    return t && TABS.includes(t) ? t : "pending";
  });
  const [dialog, setDialog] = useState<Pending>(null);
  const [note, setNote] = useState("");
  const approve = useAction((id: string) => decideReservation(id, "approved"), { success: "Approved. The faculty member was notified." });
  const reject = useAction((id: string, n: string) => decideReservation(id, "rejected", n), {
    success: "Declined. The faculty member was notified.",
    onSuccess: () => setDialog(null),
  });
  const bump = useAction(bumpReservation, { success: "Reservation overridden.", onSuccess: () => setDialog(null) });
  if (!db || !now) return <PageSkeleton />;

  const L = lookup(db);
  const queue = approvalQueue(db);
  const approved = db.reservations
    .filter((r) => r.status === "approved" && r.date >= now.today)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const recent = db.reservations
    .filter((r) => ["rejected", "cancelled", "bumped"].includes(r.status) || (r.status === "approved" && r.date < now.today))
    .sort((a, b) => (b.decidedAt ?? b.createdAt).localeCompare(a.decidedAt ?? a.createdAt))
    .slice(0, 30);

  const list = tab === "pending" ? queue : tab === "approved" ? approved : recent;

  return (
    <div>
      <PageHeader
        title="Room requests"
        description="Regular classes are never affected. Competing requests are ordered by purpose (exam → make-up → consultation → meeting → event), then by who asked first."
      />
      <DayBarLegend selection className="mb-4" />
      <Tabs value={tab} onValueChange={setTab} className="mb-4">
        <TabsList>
          <TabsTrigger value="pending">Pending ({queue.length})</TabsTrigger>
          <TabsTrigger value="approved">Upcoming approved ({approved.length})</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
      </Tabs>

      {list.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title={tab === "pending" ? "All caught up" : "Nothing to show"}>
          {tab === "pending" ? "New requests from faculty will appear here." : null}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {list.map((r, i) => {
            const room = L.rooms.get(r.roomId);
            const person = L.users.get(r.requesterId);
            const check =
              r.status === "pending"
                ? checkReservation(db, r, { today: now.today, nowTime: now.time, excludeReservationId: r.id })
                : null;
            const competing = "competing" in r ? (r.competing as Reservation[]) : [];
            const occ = occupanciesOn(db, r.date, { includePending: true, includeReleased: true }).filter(
              (o) => o.roomId === r.roomId && o.refId !== r.id,
            );
            return (
              <li key={r.id} className="rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {tab === "pending" && <span className="text-xs text-muted-foreground tabular">#{i + 1}</span>}
                      <p className="font-medium">{r.title}</p>
                      <ReservationBadge status={r.status} />
                      <span className="rounded bg-muted px-1.5 py-0.5 text-xs">{PURPOSE_LABEL[r.purpose]}</span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      <span className="text-foreground">{person?.name}</span>
                      {person?.facultyType && ` (${person.facultyType === "regular" ? "regular" : "part-time"})`} ·{" "}
                      <Link href={`/rooms/${r.roomId}`} className="hover:underline">
                        {room?.name}
                      </Link>{" "}
                      · {fmtDate(r.date, "EEE, MMM d")} · {fmtRange(r.start, r.end)} · {r.attendees} people
                      {room && r.attendees > room.capacity && <span className="text-destructive"> (over capacity)</span>}
                    </p>
                    {r.notes && <p className="mt-1 text-sm">“{r.notes}”</p>}
                    {r.decisionNote && <p className="mt-1 text-sm text-muted-foreground">Note: {r.decisionNote}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {r.status === "pending" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setNote("");
                            setDialog({ r, mode: "reject" });
                          }}
                        >
                          <X /> Decline
                        </Button>
                        <Button size="sm" disabled={approve.pending || !!check?.errors.length} onClick={() => approve.run(r.id)}>
                          <Check /> Approve
                        </Button>
                      </>
                    )}
                    {tab === "approved" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setNote("");
                          setDialog({ r, mode: "bump" });
                        }}
                      >
                        <ShieldAlert /> Override
                      </Button>
                    )}
                  </div>
                </div>

                {r.status === "pending" && (
                  <div className="mt-3 grid gap-3 md:grid-cols-[1fr_280px] md:items-center">
                    <DayBar
                      occupancies={occ}
                      dayStart={db.settings.dayStart}
                      dayEnd={db.settings.dayEnd}
                      selection={{ start: r.start, end: r.end, ok: !check?.errors.length }}
                      showHours
                    />
                    <div className="text-sm">
                      {check?.errors.length ? (
                        <p className="flex items-start gap-1.5 text-destructive">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {check.errors[0]}
                        </p>
                      ) : (
                        <p className="flex items-center gap-1.5 text-vacant">
                          <CheckCircle2 className="size-4" /> Slot is still free
                        </p>
                      )}
                      {competing.length > 0 && (
                        <p className="mt-1 text-pending">
                          Competes with: {competing.map((c) => `“${c.title}”`).join(", ")}. Approving this one blocks the others.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog?.mode === "bump" ? "Override this reservation?" : "Decline this request?"}</DialogTitle>
            <DialogDescription>
              “{dialog?.r.title}” · {dialog && fmtDate(dialog.r.date, "EEE, MMM d")} · {dialog && fmtRange(dialog.r.start, dialog.r.end)}.
              {dialog?.mode === "bump"
                ? " Use this only for institutional needs. The faculty member is notified with your reason."
                : " The faculty member is notified with your note."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            aria-label="Reason"
            placeholder={dialog?.mode === "bump" ? "Reason (required), e.g. AVR needed for the accreditation visit" : "Optional note, e.g. suggest Room 302 instead"}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Back
            </Button>
            {dialog?.mode === "bump" ? (
              <Button variant="destructive" disabled={bump.pending || !note.trim()} onClick={() => bump.run(dialog.r.id, note)}>
                Override reservation
              </Button>
            ) : (
              <Button variant="destructive" disabled={reject.pending} onClick={() => dialog && reject.run(dialog.r.id, note)}>
                Decline request
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
