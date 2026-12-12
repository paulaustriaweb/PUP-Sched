"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { CalendarCheck, CalendarX2, ClipboardCheck, DoorOpen, Gauge, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { PageHeader, PageSkeleton, StatCard } from "@/components/common/page-header";
import { UsageHeatmap } from "@/components/schedule/heatmap";
import { useDb, useNow } from "@/hooks/use-db";
import { approvalQueue } from "@/services/reservationService";
import { hourHeatmap, occupancyNow, weekUtilization } from "@/lib/engine/utilization";
import { PURPOSE_LABEL } from "@/lib/engine/conflicts";
import { lookup } from "@/lib/lookup";
import { fmtDate, fmtRange, weekdayOf } from "@/lib/time";

const utilConfig = { used: { label: "Utilization", color: "var(--chart-1)" } } satisfies ChartConfig;

export default function AdminOverviewPage() {
  const db = useDb();
  const now = useNow();
  const today = now?.today;

  const util = useMemo(() => (db && today ? weekUtilization(db, today) : []), [db, today]);
  const heat = useMemo(() => (db && today ? hourHeatmap(db, today) : []), [db, today]);
  if (!db || !now) return <PageSkeleton />;

  const L = lookup(db);
  const occ = occupancyNow(db, now.today, now.time);
  const queue = approvalQueue(db);
  const todayRes = db.reservations.filter((r) => r.date === now.today && r.status === "approved");
  const classesToday = db.classes.filter((c) => c.day === weekdayOf(now.today)).length;
  const releasedToday = db.classExceptions.filter((e) => e.date === now.today).length;
  const maintenance = db.rooms.filter((r) => r.status === "maintenance");
  const upcomingBlocks = db.blocks
    .filter((b) => b.endDate >= now.today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 4);
  const avgUtil = util.filter((u) => u.availableHours).reduce((s, u, _, a) => s + u.percent / a.length, 0);
  const chartData = util
    .filter((u) => L.rooms.get(u.roomId)?.status === "available")
    .map((u) => ({ room: L.rooms.get(u.roomId)!.code, used: u.percent }))
    .sort((a, b) => b.used - a.used);

  return (
    <div>
      <PageHeader
        title="Scheduling office"
        description={`${fmtDate(now.today, "EEEE, MMMM d")} · ${db.terms.find((t) => t.active)?.name ?? ""}`}
        actions={
          <Button asChild>
            <Link href="/admin/requests">
              <ClipboardCheck /> Review requests ({queue.length})
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Rooms in use now" value={`${occ.inUse}/${occ.total}`} hint={`${occ.percent}% of usable rooms`} icon={DoorOpen} tone="class" />
        <StatCard label="Pending requests" value={queue.length} hint={queue.length ? "Oldest first within purpose" : "All caught up"} icon={ClipboardCheck} tone="pending" />
        <StatCard label="Reservations today" value={todayRes.length} hint={`${classesToday} regular classes · ${releasedToday} released`} icon={CalendarCheck} tone="reserved" />
        <StatCard label="Avg. utilization this week" value={`${Math.round(avgUtil)}%`} hint="Class + reservation hours ÷ open hours" icon={Gauge} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <section className="rounded-xl border bg-card p-4 lg:col-span-3">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="font-semibold">Room utilization this week</h2>
            <Link href="/admin/reports" className="text-sm text-primary hover:underline">
              Full report
            </Link>
          </div>
          <p className="mb-3 text-xs text-muted-foreground">Share of open hours (Mon–Sat, 7 AM–9 PM) each room is used.</p>
          <ChartContainer config={utilConfig} className="h-64 w-full">
            <BarChart data={chartData} margin={{ left: -16, right: 4, top: 8 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="room" tickLine={false} axisLine={false} interval={0} fontSize={10} angle={-45} textAnchor="end" height={40} />
              <YAxis tickLine={false} axisLine={false} unit="%" fontSize={11} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} />
              <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent formatter={(v) => `${v}% used`} />} />
              <Bar dataKey="used" fill="var(--color-used)" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartContainer>
        </section>

        <section className="rounded-xl border bg-card p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Waiting for review</h2>
            <Link href="/admin/requests" className="text-sm text-primary hover:underline">
              Open queue
            </Link>
          </div>
          {queue.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pending requests.</p>
          ) : (
            <ul className="space-y-2">
              {queue.slice(0, 5).map((r) => (
                <li key={r.id} className="rounded-lg border p-2.5 text-sm">
                  <p className="font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {L.users.get(r.requesterId)?.name} · {L.rooms.get(r.roomId)?.code} · {fmtDate(r.date, "EEE MMM d")} {fmtRange(r.start, r.end)}
                  </p>
                  <p className="mt-1 text-xs">
                    <span className="rounded bg-muted px-1.5 py-0.5">{PURPOSE_LABEL[r.purpose]}</span>
                    {r.competing.length > 0 && <span className="ml-2 text-pending">{r.competing.length} competing</span>}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <section className="rounded-xl border bg-card p-4 lg:col-span-3">
          <h2 className="font-semibold">Peak hours this week</h2>
          <p className="mb-3 text-xs text-muted-foreground">Number of rooms in use each hour. Hover a cell for details.</p>
          <UsageHeatmap cells={heat} total={occ.total} />
        </section>
        <section className="space-y-4 lg:col-span-2">
          <div className="rounded-xl border bg-card p-4">
            <h2 className="mb-2 flex items-center gap-2 font-semibold">
              <CalendarX2 className="size-4 text-muted-foreground" /> Upcoming holidays & blocks
            </h2>
            <ul className="space-y-1.5 text-sm">
              {upcomingBlocks.length === 0 && <li className="text-muted-foreground">None scheduled.</li>}
              {upcomingBlocks.map((b) => (
                <li key={b.id} className="flex justify-between gap-2">
                  <span className="truncate">{b.title}</span>
                  <span className="shrink-0 text-muted-foreground tabular">{fmtDate(b.startDate, "MMM d")}</span>
                </li>
              ))}
            </ul>
            <Link href="/admin/calendar" className="mt-2 inline-block text-sm text-primary hover:underline">
              Manage calendar
            </Link>
          </div>
          <div className="rounded-xl border bg-card p-4">
            <h2 className="mb-2 flex items-center gap-2 font-semibold">
              <Wrench className="size-4 text-muted-foreground" /> Under maintenance
            </h2>
            {maintenance.length === 0 ? (
              <p className="text-sm text-muted-foreground">All rooms available.</p>
            ) : (
              <ul className="text-sm">
                {maintenance.map((r) => (
                  <li key={r.id}>
                    {r.name} · Floor {r.floor}
                  </li>
                ))}
              </ul>
            )}
            <Link href="/admin/rooms" className="mt-2 inline-block text-sm text-primary hover:underline">
              Manage rooms
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
