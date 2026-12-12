"use client";

import { useState } from "react";
import { CalendarX2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, SelectField, TimeSelect } from "@/components/common/fields";
import { Confirm } from "@/components/common/confirm";
import { PageHeader, PageSkeleton, EmptyState } from "@/components/common/page-header";
import { useDb, useNow } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { deleteBlock, saveBlock } from "@/services/reservationService";
import { fmtDate, fmtRange } from "@/lib/time";
import type { BlockForm } from "@/security/schemas";

const TYPE_LABEL = { holiday: "Holiday", suspension: "Class suspension", maintenance: "Maintenance", event: "Campus event" } as const;

export default function CalendarBlocksPage() {
  const db = useDb();
  const now = useNow();
  const [form, setForm] = useState<BlockForm | null>(null);
  const [allDay, setAllDay] = useState(true);
  const save = useAction((f: BlockForm) => saveBlock(null, f), { success: "Saved. Affected rooms now show as unavailable.", onSuccess: () => setForm(null) });
  const remove = useAction(deleteBlock, { success: "Removed." });
  if (!db || !now) return <PageSkeleton />;

  const set = (p: Partial<BlockForm>) => form && setForm({ ...form, ...p });
  const blocks = [...db.blocks].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const upcoming = blocks.filter((b) => b.endDate >= now.today);
  const past = blocks.filter((b) => b.endDate < now.today);
  const rooms = new Map(db.rooms.map((r) => [r.id, r]));

  const Row = ({ b }: { b: (typeof blocks)[number] }) => (
    <li className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
      <div className="w-28 shrink-0 text-sm tabular">
        {fmtDate(b.startDate, "MMM d")}
        {b.endDate !== b.startDate && ` – ${fmtDate(b.endDate, "MMM d")}`}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{b.title}</p>
        <p className="text-sm text-muted-foreground">
          {TYPE_LABEL[b.type]} · {b.scope === "campus" ? "Whole campus" : rooms.get(b.roomId ?? "")?.name} ·{" "}
          {b.startTime && b.endTime ? fmtRange(b.startTime, b.endTime) : "All day"}
        </p>
      </div>
      <Confirm title="Remove this block?" description={`${b.title} will no longer block rooms.`} confirmLabel="Remove" onConfirm={() => remove.run(b.id)}>
        <Button size="icon" variant="ghost" aria-label={`Remove ${b.title}`}>
          <Trash2 />
        </Button>
      </Confirm>
    </li>
  );

  return (
    <div>
      <PageHeader
        title="Holidays & blocks"
        description="Blocks override everything: no classes or reservations are shown as running in the blocked rooms and times."
        actions={
          <Button
            onClick={() => {
              setAllDay(true);
              setForm({ scope: "campus", startDate: now.today, endDate: now.today, type: "holiday", title: "" });
            }}
          >
            <Plus /> Add block
          </Button>
        }
      />
      {upcoming.length === 0 ? (
        <EmptyState icon={CalendarX2} title="Nothing scheduled" />
      ) : (
        <ul className="space-y-2">
          {upcoming.map((b) => (
            <Row key={b.id} b={b} />
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <>
          <h2 className="mt-8 mb-2 text-sm font-medium text-muted-foreground">Past</h2>
          <ul className="space-y-2 opacity-70">
            {past.map((b) => (
              <Row key={b.id} b={b} />
            ))}
          </ul>
        </>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a block</DialogTitle>
            <DialogDescription>For holidays, class suspensions (e.g. typhoon), maintenance, or campus events.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Title" htmlFor="b-title" className="sm:col-span-2">
                <Input id="b-title" value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Classes suspended — Typhoon signal no. 2" />
              </Field>
              <Field label="Type" htmlFor="b-type">
                <SelectField id="b-type" value={form.type} onChange={(v) => set({ type: v as BlockForm["type"] })} options={Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
              </Field>
              <Field label="Applies to" htmlFor="b-scope">
                <SelectField
                  id="b-scope"
                  value={form.scope === "campus" ? "campus" : form.roomId ?? ""}
                  onChange={(v) => (v === "campus" ? set({ scope: "campus", roomId: undefined }) : set({ scope: "room", roomId: v }))}
                  options={[{ value: "campus", label: "Whole campus" }, ...db.rooms.map((r) => ({ value: r.id, label: r.name }))]}
                />
              </Field>
              <Field label="From" htmlFor="b-start">
                <Input id="b-start" type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value, endDate: e.target.value > form.endDate ? e.target.value : form.endDate })} />
              </Field>
              <Field label="To" htmlFor="b-end">
                <Input id="b-end" type="date" value={form.endDate} min={form.startDate} onChange={(e) => set({ endDate: e.target.value })} />
              </Field>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={allDay}
                  onChange={(e) => {
                    setAllDay(e.target.checked);
                    set(e.target.checked ? { startTime: undefined, endTime: undefined } : { startTime: "13:00", endTime: "17:00" });
                  }}
                />
                All day
              </label>
              {!allDay && (
                <>
                  <Field label="Start time" htmlFor="b-st">
                    <TimeSelect id="b-st" value={form.startTime ?? "13:00"} onChange={(v) => set({ startTime: v })} from={db.settings.dayStart} to={db.settings.dayEnd} />
                  </Field>
                  <Field label="End time" htmlFor="b-et">
                    <TimeSelect id="b-et" value={form.endTime ?? "17:00"} onChange={(v) => set({ endTime: v })} from={db.settings.dayStart} to={db.settings.dayEnd} />
                  </Field>
                </>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button disabled={save.pending} onClick={() => form && save.run(form)}>
              Save block
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
