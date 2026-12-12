"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CircleAlert, CircleCheck, Download, FileUp, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Field, SelectField, TimeSelect } from "@/components/common/fields";
import { Confirm } from "@/components/common/confirm";
import { PageHeader, PageSkeleton } from "@/components/common/page-header";
import { useDb } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { commitImport, deleteClass, previewImport, saveClass, type ImportRow } from "@/services/classScheduleService";
import { checkClass } from "@/lib/engine/conflicts";
import { activeTerm } from "@/lib/engine/occupancy";
import { downloadCsv, parseCsv } from "@/integration/csv";
import { lookup } from "@/lib/lookup";
import { CLASS_DAYS, DAY_NAMES, DAY_SHORT, fmtRange } from "@/lib/time";
import type { ClassForm } from "@/security/schemas";
import type { ClassSchedule } from "@/types/domain";

const ALL = "all";
const SAMPLE = `subject_code,section,faculty_email,room,day,start,end
COMP 20013,BSIT 1-1,faculty@pupsched.demo,CL2,Sat,07:30,10:30
GEED 10063,BSOA 1-1,castillo@pupsched.demo,302,Sat,10:30,13:30
HRMA 20013,BSBA-HRM 2-1,mercado@pupsched.demo,999,Fri,13:30,16:30`;

export default function ClassesAdminPage() {
  const db = useDb();
  const [filter, setFilter] = useState({ section: ALL, faculty: ALL, room: ALL, day: ALL });
  const [editing, setEditing] = useState<{ id: string | null; form: ClassForm } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<ImportRow[] | null>(null);
  const save = useAction((id: string | null, f: ClassForm) => saveClass(id, f), { success: "Schedule saved.", onSuccess: () => setEditing(null) });
  const remove = useAction(deleteClass, { success: "Class removed." });
  const commit = useAction(commitImport, {
    success: (n) => `${n} classes imported.`,
    onSuccess: () => {
      setImportOpen(false);
      setPreview(null);
      setCsv("");
    },
  });

  const L = useMemo(() => (db ? lookup(db) : null), [db]);
  if (!db || !L) return <PageSkeleton />;

  const term = activeTerm(db);
  const rows = db.classes
    .filter(
      (c) =>
        (filter.section === ALL || c.sectionId === filter.section) &&
        (filter.faculty === ALL || c.facultyId === filter.faculty) &&
        (filter.room === ALL || c.roomId === filter.room) &&
        (filter.day === ALL || String(c.day) === filter.day),
    )
    .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || (L.rooms.get(a.roomId)?.code ?? "").localeCompare(L.rooms.get(b.roomId)?.code ?? ""));

  const f = editing?.form;
  const set = (p: Partial<ClassForm>) => editing && setEditing({ ...editing, form: { ...editing.form, ...p } });
  const live = f && term && f.subjectId && f.sectionId && f.facultyId && f.roomId ? checkClass(db, { ...f, termId: term.id }, editing?.id ?? undefined) : null;
  const open = (c?: ClassSchedule) =>
    setEditing(
      c
        ? { id: c.id, form: { subjectId: c.subjectId, sectionId: c.sectionId, facultyId: c.facultyId, roomId: c.roomId, day: c.day, start: c.start, end: c.end } }
        : { id: null, form: { subjectId: "", sectionId: "", facultyId: "", roomId: "", day: 1, start: "07:30", end: "10:30" } },
    );
  const opt = {
    sections: [...db.sections].sort((a, b) => a.label.localeCompare(b.label)).map((s) => ({ value: s.id, label: s.label })),
    faculty: db.users.filter((u) => u.role === "faculty" && u.active).sort((a, b) => a.name.localeCompare(b.name)).map((u) => ({ value: u.id, label: u.name })),
    rooms: db.rooms.map((r) => ({ value: r.id, label: `${r.name} (${r.capacity})` })),
    subjects: [...db.subjects].sort((a, b) => a.code.localeCompare(b.code)).map((s) => ({ value: s.id, label: `${s.code} · ${s.title}` })),
  };
  const okCount = preview?.filter((r) => !r.result.errors.length).length ?? 0;

  return (
    <div>
      <PageHeader
        title="Regular schedules"
        description={`${db.classes.length} classes in ${term?.name ?? "the active term"}. These have top priority — no reservation can overlap them. Clashes are blocked when saving.`}
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <FileUp /> Import CSV
            </Button>
            <Button onClick={() => open()}>
              <Plus /> Add class
            </Button>
          </>
        }
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <SelectField ariaLabel="Filter by section" value={filter.section} onChange={(v) => setFilter({ ...filter, section: v })} options={[{ value: ALL, label: "All sections" }, ...opt.sections]} />
        <SelectField ariaLabel="Filter by faculty" value={filter.faculty} onChange={(v) => setFilter({ ...filter, faculty: v })} options={[{ value: ALL, label: "All faculty" }, ...opt.faculty]} />
        <SelectField ariaLabel="Filter by room" value={filter.room} onChange={(v) => setFilter({ ...filter, room: v })} options={[{ value: ALL, label: "All rooms" }, ...db.rooms.map((r) => ({ value: r.id, label: r.name }))]} />
        <SelectField ariaLabel="Filter by day" value={filter.day} onChange={(v) => setFilter({ ...filter, day: v })} options={[{ value: ALL, label: "All days" }, ...CLASS_DAYS.map((d) => ({ value: String(d), label: DAY_NAMES[d] }))]} />
        <Button
          variant="ghost"
          onClick={() =>
            downloadCsv(
              "pup-sched-regular-schedules.csv",
              rows.map((c) => ({
                subject_code: L.subjects.get(c.subjectId)?.code,
                section: L.sections.get(c.sectionId)?.label,
                faculty_email: L.users.get(c.facultyId)?.email,
                room: L.rooms.get(c.roomId)?.code,
                day: DAY_SHORT[c.day],
                start: c.start,
                end: c.end,
              })),
            )
          }
        >
          <Download /> Export ({rows.length})
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Section</TableHead>
              <TableHead className="hidden md:table-cell">Faculty</TableHead>
              <TableHead>Room</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, 200).map((c) => (
              <TableRow key={c.id}>
                <TableCell className="whitespace-nowrap tabular">
                  <span className="font-medium">{DAY_SHORT[c.day]}</span> {fmtRange(c.start, c.end)}
                </TableCell>
                <TableCell>
                  <p className="font-medium whitespace-nowrap">{L.subjects.get(c.subjectId)?.code}</p>
                  <p className="max-w-64 truncate text-xs text-muted-foreground">{L.subjects.get(c.subjectId)?.title}</p>
                </TableCell>
                <TableCell className="whitespace-nowrap">{L.sections.get(c.sectionId)?.label}</TableCell>
                <TableCell className="hidden md:table-cell">{L.users.get(c.facultyId)?.name}</TableCell>
                <TableCell>{L.rooms.get(c.roomId)?.code}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button size="icon" variant="ghost" aria-label="Edit class" onClick={() => open(c)}>
                      <Pencil />
                    </Button>
                    <Confirm title="Remove this class?" description="It will be removed from the regular schedule for the whole term." confirmLabel="Remove" onConfirm={() => remove.run(c.id)}>
                      <Button size="icon" variant="ghost" aria-label="Remove class">
                        <Trash2 />
                      </Button>
                    </Confirm>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  No classes match these filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit regular class" : "Add regular class"}</DialogTitle>
            <DialogDescription>Repeats every week for the whole term.</DialogDescription>
          </DialogHeader>
          {f && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Subject" htmlFor="c-sub" className="sm:col-span-2">
                <SelectField id="c-sub" value={f.subjectId} onChange={(v) => set({ subjectId: v })} options={opt.subjects} />
              </Field>
              <Field label="Section" htmlFor="c-sec">
                <SelectField id="c-sec" value={f.sectionId} onChange={(v) => set({ sectionId: v })} options={opt.sections} />
              </Field>
              <Field label="Faculty" htmlFor="c-fac">
                <SelectField id="c-fac" value={f.facultyId} onChange={(v) => set({ facultyId: v })} options={opt.faculty} />
              </Field>
              <Field label="Room" htmlFor="c-room">
                <SelectField id="c-room" value={f.roomId} onChange={(v) => set({ roomId: v })} options={opt.rooms} />
              </Field>
              <Field label="Day" htmlFor="c-day">
                <SelectField id="c-day" value={String(f.day)} onChange={(v) => set({ day: Number(v) })} options={CLASS_DAYS.map((d) => ({ value: String(d), label: DAY_NAMES[d] }))} />
              </Field>
              <Field label="Start" htmlFor="c-start">
                <TimeSelect id="c-start" value={f.start} onChange={(v) => set({ start: v })} from={db.settings.dayStart} to={db.settings.dayEnd} />
              </Field>
              <Field label="End" htmlFor="c-end">
                <TimeSelect id="c-end" value={f.end} onChange={(v) => set({ end: v })} from={db.settings.dayStart} to={db.settings.dayEnd} />
              </Field>
              {live && (
                <div className="sm:col-span-2" aria-live="polite">
                  {live.errors.length === 0 ? (
                    <p className="flex items-center gap-1.5 text-sm text-vacant">
                      <CircleCheck className="size-4" /> No clashes
                    </p>
                  ) : (
                    <ul className="space-y-1 rounded-lg bg-destructive/5 p-2.5 text-sm text-destructive">
                      {live.errors.map((x) => (
                        <li key={x} className="flex items-start gap-1.5">
                          <CircleAlert className="mt-0.5 size-4 shrink-0" /> {x}
                        </li>
                      ))}
                    </ul>
                  )}
                  {live.warnings.map((x) => (
                    <p key={x} className="mt-1 flex items-start gap-1.5 text-sm text-pending">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {x}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button disabled={save.pending || !live || live.errors.length > 0} onClick={() => editing && save.run(editing.id, editing.form)}>
              Save class
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={importOpen}
        onOpenChange={(o) => {
          setImportOpen(o);
          if (!o) setPreview(null);
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Import regular schedules (CSV)</DialogTitle>
            <DialogDescription>
              Columns: <code className="font-mono text-xs">subject_code, section, faculty_email, room, day, start, end</code>. Every row is
              checked for room, faculty and section clashes before anything is saved.
            </DialogDescription>
          </DialogHeader>
          {!preview ? (
            <div className="space-y-3">
              <Textarea
                aria-label="CSV content"
                rows={8}
                value={csv}
                onChange={(e) => setCsv(e.target.value)}
                className="font-mono text-xs"
                placeholder={SAMPLE}
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
                  <FileUp className="size-4" /> Choose file
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) setCsv(await file.text());
                    }}
                  />
                </label>
                <Button variant="ghost" size="sm" onClick={() => setCsv(SAMPLE)}>
                  Use sample
                </Button>
              </div>
            </div>
          ) : (
            <div className="max-h-80 overflow-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Line</TableHead>
                    <TableHead>Row</TableHead>
                    <TableHead>Result</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.map((r) => (
                    <TableRow key={r.line}>
                      <TableCell className="tabular">{r.line}</TableCell>
                      <TableCell className="text-xs">
                        {r.raw.subject_code} · {r.raw.section} · {r.raw.room} · {r.raw.day} {r.raw.start}–{r.raw.end}
                      </TableCell>
                      <TableCell className="min-w-64 text-xs whitespace-normal">
                        {r.result.errors.length ? (
                          <span className="text-destructive">{r.result.errors.join(" ")}</span>
                        ) : (
                          <span className="text-vacant">
                            OK{r.result.warnings.length ? <span className="text-pending"> · {r.result.warnings.join(" ")}</span> : null}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <DialogFooter>
            {preview ? (
              <>
                <Button variant="outline" onClick={() => setPreview(null)}>
                  Back
                </Button>
                <Button disabled={!okCount || commit.pending} onClick={() => commit.run(preview)}>
                  Import {okCount} valid row{okCount === 1 ? "" : "s"}
                </Button>
              </>
            ) : (
              <Button disabled={!csv.trim()} onClick={() => setPreview(previewImport(parseCsv(csv)))}>
                Check rows
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
