// Application layer — Class Schedule Service (regular semester schedules, priority 1).

import { call, GatewayError, type Actor } from "@/integration/gateway";
import { classExceptions, classes, newId, sections, subjects, reservations } from "@/data/repositories";
import { getDb } from "@/data/storage";
import { classSchema, sectionSchema, subjectSchema, type ClassForm } from "@/security/schemas";
import { checkClass, type CheckResult } from "@/lib/engine/conflicts";
import { activeTerm } from "@/lib/engine/occupancy";
import { nowKeys } from "@/infrastructure/clock";
import { DAY_NAMES, overlaps, toMinutes, weekdayOf } from "@/lib/time";
import type { ClassSchedule } from "@/types/domain";

export async function saveClass(id: string | null, form: ClassForm) {
  return call(
    {
      perm: "class:manage",
      action: id ? "class.update" : "class.create",
      entity: "class",
      audit: (c) => ({ entityId: c.id, details: describe(c) }),
    },
    () => {
      const db = getDb();
      const data = classSchema.parse(form);
      const term = activeTerm(db);
      if (!term) throw new GatewayError(409, "Create a term first.");
      const input = { ...data, termId: term.id };
      const check = checkClass(db, input, id ?? undefined);
      if (check.errors.length) throw new GatewayError(409, "This schedule clashes.", check.errors);
      return id ? classes.update(id, input) : classes.insert({ id: newId("cls"), ...input });
    },
  );
}

export async function deleteClass(id: string) {
  return call(
    { perm: "class:manage", action: "class.delete", entity: "class", audit: () => ({ entityId: id }) },
    () => {
      classes.remove(id);
      classExceptions.replaceAll(classExceptions.list().filter((e) => e.classScheduleId !== id));
      return id;
    },
  );
}

export interface ImportRow {
  line: number;
  raw: Record<string, string>;
  input?: Omit<ClassSchedule, "id">;
  result: CheckResult;
}

const DAY_LOOKUP: Record<string, number> = {
  mon: 1, monday: 1, m: 1,
  tue: 2, tuesday: 2, t: 2,
  wed: 3, wednesday: 3, w: 3,
  thu: 4, thursday: 4, th: 4,
  fri: 5, friday: 5, f: 5,
  sat: 6, saturday: 6, s: 6,
};

/** Validate CSV rows (subject_code, section, faculty_email, room, day, start, end) without saving. */
export function previewImport(rows: Record<string, string>[]): ImportRow[] {
  const db = getDb();
  const term = activeTerm(db);
  const staged: ClassSchedule[] = [];
  return rows.map((raw, i) => {
    const errors: string[] = [];
    const subject = db.subjects.find((s) => s.code.toLowerCase() === (raw.subject_code ?? "").trim().toLowerCase());
    const section = db.sections.find((s) => s.label.toLowerCase() === (raw.section ?? "").trim().toLowerCase());
    const faculty = db.users.find((u) => u.email.toLowerCase() === (raw.faculty_email ?? "").trim().toLowerCase());
    const room = db.rooms.find((r) => r.code.toLowerCase() === (raw.room ?? "").trim().toLowerCase());
    const day = DAY_LOOKUP[(raw.day ?? "").trim().toLowerCase()];
    const start = (raw.start ?? "").trim().padStart(5, "0");
    const end = (raw.end ?? "").trim().padStart(5, "0");
    if (!subject) errors.push(`Unknown subject “${raw.subject_code ?? ""}”.`);
    if (!section) errors.push(`Unknown section “${raw.section ?? ""}”.`);
    if (!faculty) errors.push(`Unknown faculty email “${raw.faculty_email ?? ""}”.`);
    if (!room) errors.push(`Unknown room “${raw.room ?? ""}”.`);
    if (!day) errors.push(`Unknown day “${raw.day ?? ""}”.`);
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) errors.push("Times must be HH:mm.");
    if (errors.length || !term) return { line: i + 2, raw, result: { errors, warnings: [] } };

    const input = {
      termId: term.id,
      subjectId: subject!.id,
      sectionId: section!.id,
      facultyId: faculty!.id,
      roomId: room!.id,
      day,
      start,
      end,
    };
    // Check against saved classes AND rows staged earlier in the same file.
    const result = checkClass({ ...db, classes: [...db.classes, ...staged] }, input);
    if (!result.errors.length) staged.push({ id: `staged_${i}`, ...input });
    return { line: i + 2, raw, input, result };
  });
}

export async function commitImport(rows: ImportRow[]) {
  return call(
    {
      perm: "class:manage",
      action: "class.import",
      entity: "class",
      audit: (n) => ({ details: `${n} classes imported from CSV` }),
    },
    () => {
      const ok = rows.filter((r) => r.input && !r.result.errors.length);
      classes.insertMany(ok.map((r) => ({ id: newId("cls"), ...r.input! })));
      return ok.length;
    },
  );
}

/** Faculty: "I'm not holding this class on <date>" → the room becomes vacant for that date only. */
export async function releaseClass(classId: string, date: string, reason: string) {
  return call(
    {
      perm: "class:release",
      action: "class.release",
      entity: "class",
      audit: () => ({ entityId: classId, details: `${date}: ${reason}` }),
      events: (e) => [{ type: "class.released", exceptionId: e.id }],
    },
    (actor: Actor) => {
      const db = getDb();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) throw new GatewayError(404, "Class not found.");
      if (actor.role !== "admin" && c.facultyId !== actor.id) throw new GatewayError(403, "You can only release your own classes.");
      if (weekdayOf(date) !== c.day) throw new GatewayError(400, `This class meets on ${DAY_NAMES[c.day]}s.`);
      const { today, time } = nowKeys(db.settings);
      if (date < today || (date === today && toMinutes(c.end) <= toMinutes(time))) {
        throw new GatewayError(400, "This class has already ended.");
      }
      if (db.classExceptions.some((e) => e.classScheduleId === classId && e.date === date)) {
        throw new GatewayError(409, "Already released for that date.");
      }
      return classExceptions.insert({
        id: newId("exc"),
        classScheduleId: classId,
        date,
        type: "cancelled",
        reason: reason.trim() || "Class not held",
        createdBy: actor.id,
        createdAt: new Date().toISOString(),
      });
    },
  );
}

export async function undoRelease(exceptionId: string) {
  return call(
    { perm: "class:release", action: "class.unrelease", entity: "class", audit: (e) => ({ entityId: e.classScheduleId, details: e.date }) },
    (actor: Actor) => {
      const db = getDb();
      const ex = db.classExceptions.find((e) => e.id === exceptionId);
      if (!ex) throw new GatewayError(404, "Not found.");
      const c = db.classes.find((x) => x.id === ex.classScheduleId);
      if (actor.role !== "admin" && c?.facultyId !== actor.id) throw new GatewayError(403, "Not your class.");
      const taken = reservations
        .list()
        .find(
          (r) =>
            c &&
            r.roomId === c.roomId &&
            r.date === ex.date &&
            r.status === "approved" &&
            overlaps(r.start, r.end, c.start, c.end),
        );
      if (taken) throw new GatewayError(409, `The room was already reserved in that slot (“${taken.title}”). Ask the scheduling office.`);
      classExceptions.remove(exceptionId);
      return ex;
    },
  );
}

export async function saveSection(id: string | null, form: unknown) {
  return call(
    { perm: "academics:manage", action: id ? "section.update" : "section.create", entity: "section", audit: (s) => ({ entityId: s.id, details: s.label }) },
    () => {
      const d = sectionSchema.parse(form);
      const label = `${d.program} ${d.year}-${d.block}`;
      if (sections.list().some((s) => s.label === label && s.id !== id)) throw new GatewayError(409, `${label} already exists.`);
      return id ? sections.update(id, { ...d, label }) : sections.insert({ id: newId("sec"), ...d, label });
    },
  );
}

export async function deleteSection(id: string) {
  return call({ perm: "academics:manage", action: "section.delete", entity: "section", audit: () => ({ entityId: id }) }, () => {
    if (classes.list().some((c) => c.sectionId === id)) throw new GatewayError(409, "This section still has classes.");
    sections.remove(id);
    return id;
  });
}

export async function saveSubject(id: string | null, form: unknown) {
  return call(
    { perm: "academics:manage", action: id ? "subject.update" : "subject.create", entity: "subject", audit: (s) => ({ entityId: s.id, details: s.code }) },
    () => {
      const d = subjectSchema.parse(form);
      if (subjects.list().some((s) => s.code.toLowerCase() === d.code.toLowerCase() && s.id !== id)) {
        throw new GatewayError(409, `${d.code} already exists.`);
      }
      return id ? subjects.update(id, d) : subjects.insert({ id: newId("sub"), ...d });
    },
  );
}

export async function deleteSubject(id: string) {
  return call({ perm: "academics:manage", action: "subject.delete", entity: "subject", audit: () => ({ entityId: id }) }, () => {
    if (classes.list().some((c) => c.subjectId === id)) throw new GatewayError(409, "This subject still has classes.");
    subjects.remove(id);
    return id;
  });
}

function describe(c: ClassSchedule) {
  const db = getDb();
  const sec = db.sections.find((s) => s.id === c.sectionId)?.label;
  const sub = db.subjects.find((s) => s.id === c.subjectId)?.code;
  const room = db.rooms.find((r) => r.id === c.roomId)?.code;
  return `${sec} · ${sub} · ${room} · ${DAY_NAMES[c.day]} ${c.start}–${c.end}`;
}
