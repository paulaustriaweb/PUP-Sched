"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Field, SelectField } from "@/components/common/fields";
import { useAction } from "@/hooks/use-action";
import { releaseClass } from "@/services/classScheduleService";
import { addDaysKey, fmtDate, fmtRange, toMinutes, weekdayOf } from "@/lib/time";
import type { ClassSchedule } from "@/types/domain";

const REASONS = ["Attending a seminar / training", "Sick leave", "Official business", "Class moved online today", "Other"];

/** Faculty: "I'm not holding this class" for one date → room shows as vacant that day. */
export function ReleaseDialog({
  cls,
  label,
  today,
  nowTime,
  defaultDate,
  trigger,
}: {
  cls: ClassSchedule;
  label: string;
  today: string;
  nowTime: string;
  defaultDate?: string;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const dates: string[] = [];
  for (let d = today; dates.length < 4; d = addDaysKey(d, 1)) {
    if (weekdayOf(d) !== cls.day) continue;
    if (d === today && toMinutes(cls.end) <= toMinutes(nowTime)) continue;
    dates.push(d);
  }
  const [date, setDate] = useState(defaultDate ?? dates[0]);
  const [reason, setReason] = useState(REASONS[0]);
  const [other, setOther] = useState("");
  const action = useAction(releaseClass, {
    success: "Room released. Others can now use it for that slot.",
    onSuccess: () => setOpen(false),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Not holding this class?</DialogTitle>
          <DialogDescription>
            {label} · {fmtRange(cls.start, cls.end)}. The room will show as vacant for that date only, and your section
            will see the class as not held.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Date" htmlFor="rel-date">
            <SelectField
              id="rel-date"
              value={date}
              onChange={setDate}
              options={dates.map((d) => ({ value: d, label: fmtDate(d) + (d === today ? " (today)" : "") }))}
            />
          </Field>
          <Field label="Reason" htmlFor="rel-reason">
            <SelectField id="rel-reason" value={reason} onChange={setReason} options={REASONS.map((r) => ({ value: r, label: r }))} />
          </Field>
          {reason === "Other" && (
            <Textarea aria-label="Reason details" value={other} onChange={(e) => setOther(e.target.value)} placeholder="Short reason" maxLength={120} />
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Keep class
          </Button>
          <Button
            disabled={action.pending || !date}
            onClick={() => action.run(cls.id, date, reason === "Other" ? other || "Other" : reason)}
          >
            Release room
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
