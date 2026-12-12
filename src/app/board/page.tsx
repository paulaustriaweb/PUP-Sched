"use client";

import Link from "next/link";
import { useMemo } from "react";
import { format } from "date-fns";
import { ArrowLeft, Maximize } from "lucide-react";
import { useDb, useNow } from "@/hooks/use-db";
import { roomsWithStatus } from "@/services/views";
import { STATE_META } from "@/components/schedule/status";
import { statusLine } from "@/components/schedule/room-card";
import { Logo } from "@/components/layout/logo";
import { cn } from "@/lib/utils";
import type { RoomState } from "@/types/domain";

const TILE_BG: Record<RoomState, string> = {
  vacant: "oklch(0.47 0.12 150)",
  released: "oklch(0.47 0.09 190)",
  in_class: "oklch(0.27 0.06 22)",
  reserved: "oklch(0.42 0.13 255)",
  unclaimed: "oklch(0.52 0.12 70)",
  blocked: "oklch(0.32 0.01 260)",
};

/** Room Board — full-screen live status for a lobby TV or a phone. Refreshes on its own. */
export default function RoomBoardPage() {
  const db = useDb();
  const now = useNow();
  const views = useMemo(() => (db && now ? roomsWithStatus(db, now.today, now.time) : []), [db, now]);
  const floors = Array.from(new Set(views.map((v) => v.room.floor))).sort();

  return (
    <div className="min-h-svh p-4 text-white sm:p-6" style={{ background: "oklch(0.19 0.04 22)" }}>
      <header className="mb-5 flex flex-wrap items-center gap-4">
        <Link href="/" className="flex items-center gap-2 text-white/80 hover:text-white">
          <ArrowLeft className="size-4" />
          <Logo />
        </Link>
        <div className="ml-auto text-right">
          <p className="text-3xl font-semibold tabular sm:text-4xl">{now ? format(now.now, "h:mm a") : "—"}</p>
          <p className="text-sm text-white/70">{now ? format(now.now, "EEEE, MMMM d") : ""}</p>
        </div>
        <button
          className="rounded-md p-2 text-white/70 hover:bg-white/10 hover:text-white"
          onClick={() => document.documentElement.requestFullscreen?.()}
          aria-label="Full screen"
        >
          <Maximize className="size-5" />
        </button>
      </header>

      <div className="mb-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/80">
        {(["vacant", "released", "in_class", "reserved", "blocked"] as RoomState[]).map((s) => (
          <span key={s} className="inline-flex items-center gap-2">
            <span className="size-3 rounded-sm ring-1 ring-white/20" style={{ background: TILE_BG[s] }} /> {STATE_META[s].label}
            <span className="tabular text-white/50">({views.filter((v) => v.status.state === s).length})</span>
          </span>
        ))}
      </div>

      {floors.map((f) => (
        <section key={f} className="mb-5">
          <h2 className="mb-2 text-xs font-semibold tracking-widest text-white/50 uppercase">Floor {f}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {views
              .filter((v) => v.room.floor === f)
              .map((v) => {
                const Icon = STATE_META[v.status.state].icon;
                return (
                  <Link
                    key={v.room.id}
                    href={`/rooms/${v.room.id}`}
                    className={cn(
                      "flex min-h-32 flex-col rounded-xl p-3 ring-1 ring-white/10 transition hover:brightness-110",
                      v.status.state === "blocked" && "bg-stripes text-white/75",
                    )}
                    style={{ backgroundColor: TILE_BG[v.status.state] }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-2xl font-bold tracking-tight">{v.room.code}</span>
                      <Icon className="size-5 opacity-80" aria-hidden />
                    </div>
                    <span className="text-xs font-semibold tracking-wide uppercase opacity-90">
                      {STATE_META[v.status.state].label}
                    </span>
                    <span className="mt-auto line-clamp-2 pt-2 text-sm opacity-90">
                      {v.status.state === "vacant" || v.status.state === "released" ? statusLine(v) : v.status.occupancy?.title}
                    </span>
                    {(v.status.state === "in_class" || v.status.state === "reserved" || v.status.state === "unclaimed") && (
                      <span className="text-xs opacity-75">{statusLine(v)}</span>
                    )}
                  </Link>
                );
              })}
          </div>
        </section>
      ))}
      <p className="mt-6 text-center text-xs text-white/40">PUP-Sched prototype · demo data · updates automatically</p>
    </div>
  );
}
