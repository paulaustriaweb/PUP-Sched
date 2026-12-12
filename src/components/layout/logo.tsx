import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className, subtitle = true }: { className?: string; subtitle?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary text-primary-foreground">
        <CalendarClock className="size-5" aria-hidden />
      </span>
      <span className="leading-tight">
        <span className="block font-semibold tracking-tight whitespace-nowrap">PUP-Sched</span>
        {subtitle && <span className="block text-xs text-muted-foreground">San Juan Campus</span>}
      </span>
    </span>
  );
}
