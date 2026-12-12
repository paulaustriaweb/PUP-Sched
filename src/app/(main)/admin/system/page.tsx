"use client";

import { useRef, useState } from "react";
import { format } from "date-fns";
import { Activity, Database, Download, HardDrive, Mail, MessageSquare, RotateCcw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Confirm } from "@/components/common/confirm";
import { Field } from "@/components/common/fields";
import { PageHeader, PageSkeleton } from "@/components/common/page-header";
import { useDb } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { exportBackup, importBackup, resetDemoData, serviceHealth, updateSettings } from "@/services/systemService";
import { seededAt, storageUsage } from "@/data/storage";
import { downloadText } from "@/integration/csv";
import type { Settings } from "@/types/domain";

export default function SystemPage() {
  const db = useDb();
  const file = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const settings = useAction(updateSettings, { success: "Settings saved.", onSuccess: () => setDraft({}) });
  const reset = useAction(resetDemoData, { success: "Demo data restored." });
  const restore = useAction(importBackup, { success: "Backup restored." });
  if (!db) return <PageSkeleton />;

  const s = { ...db.settings, ...draft };
  const usage = storageUsage();
  const outbox = db.notifications
    .filter((n) => n.channel !== "in_app")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20);
  const users = new Map(db.users.map((u) => [u.id, u]));
  const seeded = seededAt();

  return (
    <div>
      <PageHeader
        title="System"
        description="Infrastructure view of the prototype. There are no servers: services run in the browser and data is kept in this browser's local storage."
      />

      <section className="mb-4">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <Activity className="size-4" /> Application services
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {serviceHealth(db).map((svc) => (
            <div key={svc.name} className="rounded-xl border bg-card p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-vacant">
                <span className="size-2 rounded-full bg-vacant" /> Operational (simulated)
              </p>
              <p className="mt-1 font-medium">{svc.name}</p>
              <p className="text-sm text-muted-foreground tabular">
                {svc.records} {svc.unit} · ~{svc.latencyMs} ms
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <HardDrive className="size-4" /> Data layer (localStorage)
          </h2>
          <p className="text-sm">
            <span className="font-medium tabular">{(usage.bytes / 1024).toFixed(1)} KB</span> used of ~5,000 KB browser limit
            {seeded && <span className="text-muted-foreground"> · demo data loaded {format(new Date(seeded), "MMM d, h:mm a")}</span>}
          </p>
          <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-0.5 text-xs text-muted-foreground tabular">
            {Object.entries(usage.perCollection).filter(([k]) => k !== "seededAt")
              .sort((a, b) => b[1] - a[1])
              .map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span>{k}</span>
                  <span>{(v / 1024).toFixed(1)} KB</span>
                </li>
              ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => downloadText(`pup-sched-backup-${format(new Date(), "yyyyMMdd-HHmm")}.json`, exportBackup())}>
              <Download /> Export backup
            </Button>
            <Button variant="outline" size="sm" onClick={() => file.current?.click()}>
              <Upload /> Restore backup
            </Button>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Backup file"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) await restore.run(await f.text());
                e.target.value = "";
              }}
            />
            <Confirm
              title="Reset all demo data?"
              description="This replaces every room, schedule, reservation and account change in this browser with the original demo data. You can export a backup first."
              confirmLabel="Reset data"
              onConfirm={() => reset.run()}
            >
              <Button variant="destructive" size="sm">
                <RotateCcw /> Reset demo data
              </Button>
            </Confirm>
          </div>
        </section>

        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <Database className="size-4" /> Scheduling rules
          </h2>
          <div className="space-y-3">
            <label className="flex items-start justify-between gap-4">
              <span>
                <span className="block text-sm font-medium">Auto-approve make-up classes</span>
                <span className="block text-xs text-muted-foreground">If the room is free, make-up class requests are confirmed without review.</span>
              </span>
              <Switch checked={s.autoApproveMakeup} onCheckedChange={(v) => setDraft({ ...draft, autoApproveMakeup: v })} />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Check-in grace (min)" htmlFor="st-grace">
                <Input id="st-grace" type="number" min={0} max={60} value={s.checkInGraceMinutes} onChange={(e) => setDraft({ ...draft, checkInGraceMinutes: Number(e.target.value) })} />
              </Field>
              <Field label="Max hours per booking" htmlFor="st-max">
                <Input id="st-max" type="number" min={1} max={14} value={s.maxReservationHours} onChange={(e) => setDraft({ ...draft, maxReservationHours: Number(e.target.value) })} />
              </Field>
              <Field label="Book up to (days ahead)" htmlFor="st-adv">
                <Input id="st-adv" type="number" min={1} max={120} value={s.advanceBookingDays} onChange={(e) => setDraft({ ...draft, advanceBookingDays: Number(e.target.value) })} />
              </Field>
            </div>
            <Button size="sm" disabled={!Object.keys(draft).length || settings.pending} onClick={() => settings.run(draft)}>
              Save rules
            </Button>
          </div>
        </section>
      </div>

      <section className="mt-4 rounded-xl border bg-card p-4">
        <h2 className="mb-1 font-semibold">Notification outbox</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          Email and SMS are <strong>simulated</strong>: messages are written here instead of being sent. A real rollout would connect an SMS
          gateway so faculty without data still get notices.
        </p>
        {outbox.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet. Approve or decline a request to see messages here.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Channel</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Message</TableHead>
                <TableHead>When</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {outbox.map((n) => {
                const u = users.get(n.userId);
                return (
                  <TableRow key={n.id}>
                    <TableCell className="whitespace-nowrap">
                      {n.channel === "email_sim" ? (
                        <span className="inline-flex items-center gap-1 text-sm"><Mail className="size-3.5" /> Email</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-sm"><MessageSquare className="size-3.5" /> SMS</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">{n.channel === "email_sim" ? u?.email : u?.name}</TableCell>
                    <TableCell className="max-w-md text-sm">
                      <span className="font-medium">{n.title}.</span> <span className="text-muted-foreground">{n.body}</span>
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{format(new Date(n.createdAt), "MMM d, h:mm a")}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
