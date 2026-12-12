"use client";

import { useState } from "react";
import { addHours, format, setHours, setMinutes } from "date-fns";
import { Clock, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDb, useNow } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { setDemoClock } from "@/services/systemService";
import { addDaysKey, dateKey, weekdayOf } from "@/lib/time";

export function DemoClock() {
  const db = useDb();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const action = useAction(setDemoClock, { success: "Demo clock updated" });
  if (!db || !now) return <div className="h-8 w-40" />;
  const simulated = !!db.settings.simulatedNow;

  const jump = (d: Date) => action.run(d.toISOString());
  const nextClassDay = () => {
    let k = dateKey(now.now);
    if (weekdayOf(k) === 0) k = addDaysKey(k, 1);
    return new Date(`${k}T00:00:00`);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setDate(now.today);
          setTime(now.time);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5 tabular" aria-label="Demo clock">
          {simulated ? <FlaskConical className="text-pending" /> : <Clock />}
          <span className="hidden sm:inline">{format(now.now, "EEE, MMM d · h:mm a")}</span>
          <span className="sm:hidden">{format(now.now, "EEE h:mm a")}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="space-y-3">
          <div>
            <p className="font-medium">Demo clock</p>
            <p className="text-sm text-muted-foreground">
              {simulated
                ? "The app is using a simulated time so you can demo any moment of the week."
                : "The app is using your device's real time."}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              ["Mon 8:00 AM", 1, 8, 0],
              ["Tue 11:00 AM", 2, 11, 0],
              ["Wed 2:00 PM", 3, 14, 0],
              ["Thu 5:00 PM", 4, 17, 0],
            ].map(([label, wd, h, m]) => (
              <Button
                key={label as string}
                variant="secondary"
                size="sm"
                disabled={action.pending}
                onClick={() => {
                  const base = nextClassDay();
                  let k = dateKey(base);
                  while (weekdayOf(k) !== wd) k = addDaysKey(k, 1);
                  jump(setMinutes(setHours(new Date(`${k}T00:00:00`), h as number), m as number));
                }}
              >
                {label as string}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="dc-date">Date</Label>
              <Input id="dc-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dc-time">Time</Label>
              <Input id="dc-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={action.pending || !date || !time} onClick={() => jump(new Date(`${date}T${time}:00`))}>
              Set time
            </Button>
            <Button size="sm" variant="outline" disabled={action.pending} onClick={() => jump(addHours(now.now, 1))}>
              +1 hour
            </Button>
            {simulated && (
              <Button size="sm" variant="ghost" disabled={action.pending} onClick={() => action.run(null)}>
                Use real time
              </Button>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
