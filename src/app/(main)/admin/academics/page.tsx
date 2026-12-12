"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Field, SelectField } from "@/components/common/fields";
import { Confirm } from "@/components/common/confirm";
import { PageHeader, PageSkeleton } from "@/components/common/page-header";
import { useDb } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { PROGRAMS } from "@/lib/programs";
import { deleteSection, deleteSubject, saveSection, saveSubject } from "@/services/classScheduleService";

export default function AcademicsPage() {
  const db = useDb();
  const [sec, setSec] = useState({ program: "", year: "1", block: "1", size: "40" });
  const [sub, setSub] = useState({ code: "", title: "", units: "3", kind: "lecture" });
  const addSec = useAction(() => saveSection(null, sec), { success: "Section added.", onSuccess: () => setSec({ ...sec, block: String(Number(sec.block) + 1) }) });
  const addSub = useAction(() => saveSubject(null, sub), { success: "Subject added.", onSuccess: () => setSub({ code: "", title: "", units: "3", kind: "lecture" }) });
  const delSec = useAction(deleteSection, { success: "Section deleted." });
  const delSub = useAction(deleteSubject, { success: "Subject deleted." });
  if (!db) return <PageSkeleton />;
  const term = db.terms.find((t) => t.active);
  const count = (key: "sectionId" | "subjectId", id: string) => db.classes.filter((c) => c[key] === id).length;

  return (
    <div>
      <PageHeader
        title="Sections & subjects"
        description={term ? `Active term: ${term.name} (${term.startDate} to ${term.endDate})` : "No active term"}
      />
      <Tabs defaultValue="sections">
        <TabsList className="mb-4">
          <TabsTrigger value="sections">Sections ({db.sections.length})</TabsTrigger>
          <TabsTrigger value="subjects">Subjects ({db.subjects.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="sections">
          <form
            className="mb-4 grid items-end gap-3 rounded-xl border bg-card p-4 sm:grid-cols-5"
            onSubmit={(e) => {
              e.preventDefault();
              addSec.run();
            }}
          >
            <Field label="Program" htmlFor="s-prog">
              <SelectField
                id="s-prog"
                value={sec.program}
                onChange={(v) => setSec({ ...sec, program: v })}
                placeholder="Choose program"
                options={PROGRAMS.map((p) => ({ value: p.code, label: `${p.code} – ${p.name}` }))}
              />
            </Field>
            <Field label="Year" htmlFor="s-year">
              <Input id="s-year" type="number" min={1} max={5} value={sec.year} onChange={(e) => setSec({ ...sec, year: e.target.value })} />
            </Field>
            <Field label="Block" htmlFor="s-block">
              <Input id="s-block" type="number" min={1} value={sec.block} onChange={(e) => setSec({ ...sec, block: e.target.value })} />
            </Field>
            <Field label="Students" htmlFor="s-size">
              <Input id="s-size" type="number" min={1} value={sec.size} onChange={(e) => setSec({ ...sec, size: e.target.value })} />
            </Field>
            <Button type="submit" disabled={addSec.pending}>
              <Plus /> Add section
            </Button>
          </form>
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Section</TableHead>
                  <TableHead className="text-right">Students</TableHead>
                  <TableHead className="text-right">Classes</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...db.sections].sort((a, b) => a.label.localeCompare(b.label)).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.label}</TableCell>
                    <TableCell className="text-right tabular">{s.size}</TableCell>
                    <TableCell className="text-right tabular">{count("sectionId", s.id)}</TableCell>
                    <TableCell>
                      <Confirm title={`Delete ${s.label}?`} description="Sections that still have classes can't be deleted." onConfirm={() => delSec.run(s.id)}>
                        <Button size="icon" variant="ghost" aria-label={`Delete ${s.label}`}>
                          <Trash2 />
                        </Button>
                      </Confirm>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
        <TabsContent value="subjects">
          <form
            className="mb-4 grid items-end gap-3 rounded-xl border bg-card p-4 sm:grid-cols-6"
            onSubmit={(e) => {
              e.preventDefault();
              addSub.run();
            }}
          >
            <Field label="Code" htmlFor="sb-code">
              <Input id="sb-code" value={sub.code} onChange={(e) => setSub({ ...sub, code: e.target.value })} placeholder="COMP 20043" required />
            </Field>
            <Field label="Title" htmlFor="sb-title" className="sm:col-span-2">
              <Input id="sb-title" value={sub.title} onChange={(e) => setSub({ ...sub, title: e.target.value })} required />
            </Field>
            <Field label="Units" htmlFor="sb-units">
              <Input id="sb-units" type="number" min={1} max={6} value={sub.units} onChange={(e) => setSub({ ...sub, units: e.target.value })} />
            </Field>
            <Field label="Kind" htmlFor="sb-kind">
              <SelectField id="sb-kind" value={sub.kind} onChange={(v) => setSub({ ...sub, kind: v })} options={[{ value: "lecture", label: "Lecture" }, { value: "lab", label: "Laboratory" }]} />
            </Field>
            <Button type="submit" disabled={addSub.pending}>
              <Plus /> Add subject
            </Button>
          </form>
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Kind</TableHead>
                  <TableHead className="text-right">Classes</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...db.subjects].sort((a, b) => a.code.localeCompare(b.code)).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium whitespace-nowrap">{s.code}</TableCell>
                    <TableCell>{s.title}</TableCell>
                    <TableCell className="capitalize">{s.kind}</TableCell>
                    <TableCell className="text-right tabular">{count("subjectId", s.id)}</TableCell>
                    <TableCell>
                      <Confirm title={`Delete ${s.code}?`} description="Subjects that still have classes can't be deleted." onConfirm={() => delSub.run(s.id)}>
                        <Button size="icon" variant="ghost" aria-label={`Delete ${s.code}`}>
                          <Trash2 />
                        </Button>
                      </Confirm>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
