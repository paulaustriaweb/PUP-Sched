"use client";

import Link from "next/link";
import { formatDistanceStrict } from "date-fns";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDb, useNow } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { markNotificationsRead } from "@/services/reservationService";
import { cn } from "@/lib/utils";

export function NotificationBell({ userId }: { userId: string }) {
  const db = useDb();
  const now = useNow();
  const mark = useAction(markNotificationsRead);
  if (!db || !now) return null;
  const mine = db.notifications
    .filter((n) => n.userId === userId && n.channel === "in_app")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unread = mine.filter((n) => !n.read);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications, ${unread.length} unread`}>
          <Bell />
          {unread.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <p className="text-sm font-medium">Notifications</p>
          {unread.length > 0 && (
            <Button variant="link" size="xs" onClick={() => mark.run(unread.map((n) => n.id))}>
              Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {mine.length === 0 && <p className="p-4 text-sm text-muted-foreground">No notifications yet.</p>}
          {mine.slice(0, 12).map((n) => (
            <Link
              key={n.id}
              href={n.link ?? "#"}
              onClick={() => !n.read && mark.run([n.id])}
              className={cn("block border-b px-3 py-2.5 text-sm last:border-0 hover:bg-muted", !n.read && "bg-primary/[0.04]")}
            >
              <div className="flex items-start gap-2">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-primary")} />
                <div className="min-w-0">
                  <p className="font-medium">{n.title}</p>
                  <p className="text-muted-foreground">{n.body}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatDistanceStrict(new Date(n.createdAt), now.now, { addSuffix: true })}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
