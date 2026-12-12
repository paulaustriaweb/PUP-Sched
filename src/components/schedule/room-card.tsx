"use client";

import Link from "next/link";
import { Monitor, Projector, Snowflake, Tv, Users, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtTime } from "@/lib/time";
import type { RoomView } from "@/services/views";
import { ROOM_TYPE_LABEL } from "@/services/roomService";
import { StatusBadge, STATE_META } from "./status";
import { DayBar } from "./day-bar";

const FEATURE_ICON: Record<string, typeof Tv> = {
  projector: Projector,
  tv: Tv,
  aircon: Snowflake,
  pcs: Monitor,
  "sound system": Volume2,
};

export function FeatureIcons({ features }: { features: string[] }) {
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      {features
        .filter((f) => FEATURE_ICON[f])
        .map((f) => {
          const Icon = FEATURE_ICON[f];
          return <Icon key={f} className="size-3.5" aria-label={f} />;
        })}
    </span>
  );
}

export function statusLine(v: RoomView): string {
  const s = v.status;
  if (s.state === "vacant" || s.state === "released") {
    return s.nextBusyAt ? `Free until ${fmtTime(s.nextBusyAt)}` : "Free for the rest of the day";
  }
  if (s.state === "blocked") return s.occupancy?.title ?? "Unavailable";
  return s.nextFreeAt ? `Free at ${fmtTime(s.nextFreeAt)}` : "Busy until closing";
}

export function RoomCard({
  view,
  dayStart,
  dayEnd,
  nowTime,
  action,
}: {
  view: RoomView;
  dayStart: string;
  dayEnd: string;
  nowTime?: string;
  action?: React.ReactNode;
}) {
  const { room, status } = view;
  const meta = STATE_META[status.state];
  return (
    <div className="group relative flex flex-col rounded-xl border bg-card p-4 transition hover:border-primary/40 hover:shadow-sm">
      <span className={cn("absolute inset-y-3 left-0 w-1 rounded-r-full", meta.dot)} aria-hidden />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/rooms/${room.id}`} className="font-semibold tracking-tight after:absolute after:inset-0">
            {room.name}
          </Link>
          <p className="text-xs text-muted-foreground">
            Floor {room.floor} · {ROOM_TYPE_LABEL[room.type]}
          </p>
        </div>
        <StatusBadge state={status.state} compact />
      </div>
      <p className="mt-3 text-sm font-medium">{statusLine(view)}</p>
      <p className="min-h-5 truncate text-xs text-muted-foreground">
        {status.state === "in_class" || status.state === "reserved" || status.state === "unclaimed"
          ? status.occupancy?.title
          : status.state === "released"
            ? status.occupancy?.subtitle
            : " "}
      </p>
      <DayBar className="mt-3" occupancies={view.day} dayStart={dayStart} dayEnd={dayEnd} nowTime={nowTime} />
      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Users className="size-3.5" aria-hidden /> {room.capacity}
        </span>
        <FeatureIcons features={room.features} />
      </div>
      {action && <div className="relative z-10 mt-3">{action}</div>}
    </div>
  );
}
