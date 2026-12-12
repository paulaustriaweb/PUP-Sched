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
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { cn } from "@/lib/utils";
import type { RoomState } from "@/types/domain";

// Light tiles: tinted background + strong status color, readable from across a lobby.
const TILE: Record<RoomState, { tile: string; accent: string; swatch: string }> = {
  vacant: { tile: "bg-vacant-bg ring-vacant/25", accent: "text-vacant", swatch: "bg-vacant" },
  released: { tile: "bg-released-bg ring-released/25", accent: "text-released", swatch: "bg-released" },
  in_class: { tile: "bg-class-bg ring-class/20", accent: "text-class", swatch: "bg-class" },
  reserved: { tile: "bg-reserved-bg ring-reserved/25", accent: "text-reserved", swatch: "bg-reserved" },
  unclaimed: { tile: "bg-pending-bg ring-pending/30", accent: "text-pending", swatch: "bg-pending" },
  blocked: { tile: "bg-blocked-bg bg-stripes ring-blocked/20", accent: "text-blocked", swatch: "bg-blocked" },
};

/** Room Board — full-screen live status for a lobby TV or a phone. Refreshes on its own. */
export default function RoomBoardPage() {
  const db = useDb();
  const now = useNow();
  const views = useMemo(() => (db && now ? roomsWithStatus(db, now.today, now.time) : []), [db, now]);
  const floors = Array.from(new Set(views.map((v) => v.room.floor))).sort();

  return (
    <div className="min-h-svh bg-background p-4 text-foreground sm:p-6">
      <header className="mb-5 flex flex-wrap items-center gap-4">
        <Link href="/" className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          <Logo />
        </Link>
        <div className="ml-auto text-right">
          <p className="text-3xl font-semibold tabular sm:text-4xl">{now ? format(now.now, "h:mm a") : "—"}</p>
          <p className="text-sm text-muted-foreground">{now ? format(now.now, "EEEE, MMMM d") : ""}</p>
        </div>
        <ThemeToggle />
        <button
          className="hidden rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground sm:inline-flex"
          onClick={() => document.documentElement.requestFullscreen?.()}
          aria-label="Full screen"
        >
          <Maximize className="size-5" />
        </button>
      </header>

      <div className="mb-5 flex flex-wrap gap-x-5 gap-y-2 rounded-xl border bg-card px-4 py-2.5 text-sm text-muted-foreground">
        {(["vacant", "released", "in_class", "reserved", "blocked"] as RoomState[]).map((s) => (
          <span key={s} className="inline-flex items-center gap-2">
            <span className={cn("size-3 rounded-sm", TILE[s].swatch)} /> {STATE_META[s].label}
            <span className="tabular text-muted-foreground/70">({views.filter((v) => v.status.state === s).length})</span>
          </span>
        ))}
      </div>

      {floors.map((f) => (
        <section key={f} className="mb-5">
          <h2 className="mb-2 text-xs font-semibold tracking-widest text-muted-foreground uppercase">Floor {f}</h2>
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
                      "flex min-h-32 flex-col rounded-2xl p-3 ring-1 transition hover:brightness-[0.98]",
                      TILE[v.status.state].tile,
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-2xl font-bold tracking-tight">{v.room.code}</span>
                      <Icon className={cn("size-5", TILE[v.status.state].accent)} aria-hidden />
                    </div>
                    <span className={cn("text-xs font-semibold tracking-wide uppercase", TILE[v.status.state].accent)}>
                      {STATE_META[v.status.state].label}
                    </span>
                    <span className="mt-auto line-clamp-2 pt-2 text-sm text-foreground/80">
                      {v.status.state === "vacant" || v.status.state === "released" ? statusLine(v) : v.status.occupancy?.title}
                    </span>
                    {(v.status.state === "in_class" || v.status.state === "reserved" || v.status.state === "unclaimed") && (
                      <span className="text-xs text-muted-foreground">{statusLine(v)}</span>
                    )}
                  </Link>
                );
              })}
          </div>
        </section>
      ))}
      <p className="mt-6 text-center text-xs text-muted-foreground">PUP-Sched prototype · demo data · updates automatically</p>
    </div>
  );
}
