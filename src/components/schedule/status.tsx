import { Ban, CircleCheck, CircleDot, CalendarCheck, DoorOpen, Hourglass, Clock3 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReservationStatus, RoomState } from "@/types/domain";

export const STATE_META: Record<
  RoomState,
  { label: string; icon: typeof CircleCheck; text: string; bg: string; dot: string }
> = {
  vacant: { label: "Vacant", icon: DoorOpen, text: "text-vacant", bg: "bg-vacant-bg", dot: "bg-vacant" },
  released: { label: "Vacant · released", icon: DoorOpen, text: "text-released", bg: "bg-released-bg", dot: "bg-released" },
  in_class: { label: "In class", icon: CircleDot, text: "text-class", bg: "bg-class-bg", dot: "bg-class" },
  reserved: { label: "Reserved", icon: CalendarCheck, text: "text-reserved", bg: "bg-reserved-bg", dot: "bg-reserved" },
  unclaimed: { label: "Reserved · not checked in", icon: Clock3, text: "text-pending", bg: "bg-pending-bg", dot: "bg-pending" },
  blocked: { label: "Unavailable", icon: Ban, text: "text-blocked", bg: "bg-blocked-bg", dot: "bg-blocked" },
};

export function StatusBadge({ state, className, compact }: { state: RoomState; className?: string; compact?: boolean }) {
  const m = STATE_META[state];
  const Icon = m.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        m.bg,
        m.text,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {compact ? m.label.split(" · ")[0] : m.label}
    </span>
  );
}

export const RES_STATUS_META: Record<ReservationStatus, { label: string; cls: string; icon: typeof CircleCheck }> = {
  pending: { label: "Pending", cls: "bg-pending-bg text-pending", icon: Hourglass },
  approved: { label: "Approved", cls: "bg-vacant-bg text-vacant", icon: CircleCheck },
  rejected: { label: "Declined", cls: "bg-class-bg text-class", icon: Ban },
  cancelled: { label: "Cancelled", cls: "bg-blocked-bg text-blocked", icon: Ban },
  bumped: { label: "Overridden", cls: "bg-class-bg text-class", icon: Ban },
};

export function ReservationBadge({ status }: { status: ReservationStatus }) {
  const m = RES_STATUS_META[status];
  const Icon = m.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", m.cls)}>
      <Icon className="size-3.5" aria-hidden />
      {m.label}
    </span>
  );
}
