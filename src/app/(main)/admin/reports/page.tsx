"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, PageSkeleton } from "@/components/common/page-header";
import { UsageHeatmap } from "@/components/schedule/heatmap";
import { WeekNav } from "@/components/schedule/week-nav";
import { useDb, useNow } from "@/hooks/use-db";
import { downloadCsv } from "@/integration/csv";
import { hourHeatmap, weekUtilization } from "@/lib/engine/utilization";
import { PURPOSE_LABEL } from "@/lib/engine/conflicts";
import { addDaysKey, fmtDate, hoursBetween, mondayOf } from "@/lib/time";
import type { ReservationPurpose } from "@/types/domain";

const purposeConfig = { count: { label: "Requests", color: "var(--chart-1)" } } satisfies ChartConfig;

export default function ReportsPage() {
  const db = useDb();
  const now = useNow();
  const [week, setWeek] = useState("");
  const anchor = week || now?.today || "";
  const util = useMemo(() => (db && anchor ? weekUtilization(db, anchor) : []), [db, anchor]);
  const heat = useMemo(() => (db && anchor ? hourHeatmap(db, anchor) : []), [db, anchor]);
  if (!db || !now) return <PageSkeleton />;

  const monday = mondayOf(anchor);
  const saturday = addDaysKey(monday, 5);
  const rooms = new Map(db.rooms.map((r) => [r.id, r]));
  const weekRes = db.reservations.filter((r) => r.date >= monday && r.date <= saturday);
  const byPurpose = (Object.keys(PURPOSE_LABEL) as ReservationPurpose[]).map((p) => ({
    purpose: PURPOSE_LABEL[p],
    count: weekRes.filter((r) => r.purpose === p).length,
  }));
  const statusCounts = ["approved", "pending", "rejected", "cancelled", "bumped"].map((s) => ({
    s,
    n: weekRes.filter((r) => r.status === s).length,
  }));
  const facultyLoad = db.users
    .filter((u) => u.role === "faculty")
    .map((u) => {
      const cls = db.classes.filter((c) => c.facultyId === u.id);
      return {
        name: u.name,
        type: u.facultyType === "part_time" ? "Part-time" : "Regular",
        classes: cls.length,
        hours: cls.reduce((s, c) => s + hoursBetween(c.start, c.end), 0),
        released: db.classExceptions.filter((e) => cls.some((c) => c.id === e.classScheduleId) && e.date >= monday && e.date <= saturday).length,
        reservations: weekRes.filter((r) => r.requesterId === u.id && r.status === "approved").length,
      };
    })
    .sort((a, b) => b.hours - a.hours);
  const utilRows = util
    .map((u) => ({ ...u, room: rooms.get(u.roomId)! }))
    .sort((a, b) => b.percent - a.percent);
  const usable = db.rooms.filter((r) => r.status === "available").length;

  return (
    <div>
      <PageHeader
        title="Reports"
        description={`Week of ${fmtDate(monday, "MMM d")} – ${fmtDate(saturday, "MMM d, yyyy")}. Figures come from the regular schedule plus approved reservations.`}
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <WeekNav value={anchor} onChange={setWeek} today={now.today} />
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer /> Print
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 *:min-w-0 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Utilization by room</h2>
            <Button
              variant="ghost"
              size="sm"
              className="no-print"
              onClick={() =>
                downloadCsv(
                  `room-utilization-${monday}.csv`,
                  utilRows.map((u) => ({
                    room: u.room.code,
                    name: u.room.name,
                    class_hours: u.classHours,
                    reservation_hours: u.reservationHours,
                    open_hours: u.availableHours,
                    utilization_percent: u.percent,
                  })),
                )
              }
            >
              <Download /> CSV
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Room</TableHead>
                <TableHead className="text-right">Class h</TableHead>
                <TableHead className="text-right">Reserved h</TableHead>
                <TableHead className="w-40">Used</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {utilRows.map((u) => (
                <TableRow key={u.roomId}>
                  <TableCell>
                    {u.room.name}
                    {u.room.status === "maintenance" && <span className="ml-1 text-xs text-muted-foreground">(maintenance)</span>}
                  </TableCell>
                  <TableCell className="text-right tabular">{u.classHours}</TableCell>
                  <TableCell className="text-right tabular">{u.reservationHours}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Progress value={u.percent} className="h-1.5" aria-label={`${u.percent}%`} />
                      <span className="w-9 text-right text-xs tabular">{u.percent}%</span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>

        <div className="space-y-4">
          <section className="rounded-xl border bg-card p-4">
            <h2 className="font-semibold">Peak hours</h2>
            <p className="mb-3 text-xs text-muted-foreground">Rooms in use per hour (of {usable} usable rooms).</p>
            <UsageHeatmap cells={heat} total={usable} />
          </section>
          <section className="rounded-xl border bg-card p-4">
            <h2 className="font-semibold">Reservation requests this week</h2>
            <p className="mb-2 text-xs text-muted-foreground">
              {statusCounts.map(({ s, n }) => `${n} ${s}`).join(" · ")}
            </p>
            <ChartContainer config={purposeConfig} className="h-48 w-full">
              <BarChart data={byPurpose} layout="vertical" margin={{ left: 8, right: 16 }} barCategoryGap={4}>
                <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} />
                <YAxis type="category" dataKey="purpose" width={110} tickLine={false} axisLine={false} fontSize={11} />
                <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent />} />
                <Bar dataKey="count" fill="var(--color-count)" radius={[0, 4, 4, 0]} maxBarSize={18} />
              </BarChart>
            </ChartContainer>
          </section>
        </div>
      </div>

      <section className="mt-4 rounded-xl border bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Faculty teaching load</h2>
          <Button variant="ghost" size="sm" className="no-print" onClick={() => downloadCsv(`faculty-load-${monday}.csv`, facultyLoad)}>
            <Download /> CSV
          </Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Faculty</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="text-right">Classes</TableHead>
              <TableHead className="text-right">Hours / week</TableHead>
              <TableHead className="text-right">Released this week</TableHead>
              <TableHead className="text-right">Reservations this week</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {facultyLoad.map((f) => (
              <TableRow key={f.name}>
                <TableCell>{f.name}</TableCell>
                <TableCell>{f.type}</TableCell>
                <TableCell className="text-right tabular">{f.classes}</TableCell>
                <TableCell className="text-right tabular">{f.hours}</TableCell>
                <TableCell className="text-right tabular">{f.released}</TableCell>
                <TableCell className="text-right tabular">{f.reservations}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
