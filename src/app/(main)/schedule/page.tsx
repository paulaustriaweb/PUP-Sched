"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Printer, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SelectField } from "@/components/common/fields";
import { PageHeader, PageSkeleton } from "@/components/common/page-header";
import { TimetableGrid, Legend } from "@/components/schedule/timetable-grid";
import { WeekNav } from "@/components/schedule/week-nav";
import { useDb, useNow } from "@/hooks/use-db";
import { weekDates, weekEvents } from "@/services/views";
import { fmtDate, fmtRange } from "@/lib/time";

type Mode = "section" | "faculty" | "room";
const PREF_KEY = "pupsched:prefs:section";

function ScheduleView() {
  const db = useDb();
  const now = useNow();
  const router = useRouter();
  const params = useSearchParams();
  const mode = (params.get("by") as Mode) || "section";
  const id = params.get("id") ?? "";
  const [week, setWeek] = useState("");
  const [saved, setSaved] = useState<string | null>(() =>
    typeof window === "undefined" ? null : window.localStorage.getItem(PREF_KEY),
  );

  // Students: open "my section" automatically.
  useEffect(() => {
    if (!id && mode === "section" && saved) router.replace(`/schedule?by=section&id=${saved}`);
  }, [id, mode, saved, router]);

  const anchor = week || now?.today || "";
  const events = useMemo(
    () =>
      db && id && anchor
        ? weekEvents(db, anchor, mode === "section" ? { sectionId: id } : mode === "faculty" ? { facultyId: id } : { roomId: id })
        : [],
    [db, anchor, mode, id],
  );
  if (!db || !now) return <PageSkeleton />;

  const options =
    mode === "section"
      ? [...db.sections].sort((a, b) => a.label.localeCompare(b.label)).map((s) => ({ value: s.id, label: s.label }))
      : mode === "faculty"
        ? db.users
            .filter((u) => u.role === "faculty")
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((u) => ({ value: u.id, label: u.name }))
        : db.rooms.map((r) => ({ value: r.id, label: r.name }));
  const selectedLabel = options.find((o) => o.value === id)?.label;
  const set = (m: Mode, v: string) => router.replace(`/schedule?by=${m}${v ? `&id=${v}` : ""}`);
  const releasedThisWeek = events.filter((e) => e.kind === "released");

  return (
    <div>
      <PageHeader
        title="Class schedules"
        description="Weekly timetable by section, faculty member or room. Released classes (not held that day) are crossed out."
        actions={
          id ? (
            <Button variant="outline" size="sm" onClick={() => window.print()} className="no-print">
              <Printer /> Print
            </Button>
          ) : undefined
        }
      />
      <div className="mb-4 flex flex-wrap items-end gap-3 no-print">
        <Tabs value={mode} onValueChange={(v) => set(v as Mode, "")}>
          <TabsList>
            <TabsTrigger value="section">Section</TabsTrigger>
            <TabsTrigger value="faculty">Faculty</TabsTrigger>
            <TabsTrigger value="room">Room</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="w-64">
          <SelectField
            ariaLabel={`Choose a ${mode}`}
            value={id}
            onChange={(v) => set(mode, v)}
            options={options}
            placeholder={`Choose a ${mode}…`}
          />
        </div>
        {mode === "section" && id && (
          <Button
            variant={saved === id ? "secondary" : "ghost"}
            size="sm"
            onClick={() => {
              if (saved === id) {
                window.localStorage.removeItem(PREF_KEY);
                setSaved(null);
              } else {
                window.localStorage.setItem(PREF_KEY, id);
                setSaved(id);
              }
            }}
          >
            <Star className={saved === id ? "fill-gold text-gold" : ""} />
            {saved === id ? "My section" : "Set as my section"}
          </Button>
        )}
        <div className="ml-auto">
          <WeekNav value={anchor} onChange={setWeek} today={now.today} />
        </div>
      </div>

      {releasedThisWeek.length > 0 && (
        <div className="mb-4 rounded-lg border border-released/30 bg-released-bg px-4 py-3 text-sm text-released">
          <p className="font-medium">Heads up: {releasedThisWeek.length} class{releasedThisWeek.length > 1 ? "es" : ""} not held this week</p>
          <ul className="mt-1 list-inside list-disc">
            {releasedThisWeek.map((e) => (
              <li key={e.id}>
                {e.title} — {fmtDate(weekDates(anchor)[e.day], "EEE, MMM d")} {fmtRange(e.start, e.end)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {id ? (
        <>
          <h2 className="mb-2 hidden text-lg font-semibold print:block">
            {selectedLabel}
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              Week of {fmtDate(weekDates(anchor)[1], "MMM d")} – {fmtDate(weekDates(anchor)[6], "MMM d, yyyy")}
            </span>
          </h2>
          <div className="print:break-inside-avoid">
            <TimetableGrid
              events={events}
              dayStart={db.settings.dayStart}
              dayEnd={db.settings.dayEnd}
              dates={weekDates(anchor)}
              today={now.today}
              nowTime={now.time}
            />
            <div className="mt-3">
              <Legend kinds={["class", "reservation", "released", "block"]} />
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
          Choose a {mode} above to see its weekly timetable.
        </div>
      )}
    </div>
  );
}

export default function SchedulePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ScheduleView />
    </Suspense>
  );
}
