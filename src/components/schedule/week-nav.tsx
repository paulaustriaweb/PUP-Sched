"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addDaysKey, fmtDate, mondayOf } from "@/lib/time";

export function WeekNav({ value, onChange, today }: { value: string; onChange: (d: string) => void; today: string }) {
  const monday = mondayOf(value);
  const isThisWeek = monday === mondayOf(today);
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon" aria-label="Previous week" onClick={() => onChange(addDaysKey(monday, -7))}>
        <ChevronLeft />
      </Button>
      <span className="min-w-40 text-center text-sm font-medium tabular">
        {fmtDate(monday, "MMM d")} – {fmtDate(addDaysKey(monday, 5), "MMM d, yyyy")}
      </span>
      <Button variant="outline" size="icon" aria-label="Next week" onClick={() => onChange(addDaysKey(monday, 7))}>
        <ChevronRight />
      </Button>
      {!isThisWeek && (
        <Button variant="ghost" size="sm" onClick={() => onChange(today)}>
          This week
        </Button>
      )}
    </div>
  );
}
