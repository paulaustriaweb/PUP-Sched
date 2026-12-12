"use client";

import { DoorOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAction } from "@/hooks/use-action";
import { endReservationEarly } from "@/services/reservationService";
import { fmtTime } from "@/lib/time";
import type { Reservation } from "@/types/domain";

/** For a booking in progress: free the rest of the slot, keep the used part on record. */
export function EndEarlyButton({ r, roomName, nowTime }: { r: Reservation; roomName?: string; nowTime: string }) {
  const end = useAction(endReservationEarly, { success: "Done. The rest of your time is free for others." });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={end.pending}>
          <DoorOpen /> Done early
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Finished with the room?</AlertDialogTitle>
          <AlertDialogDescription>
            “{r.title}” in {roomName ?? "the room"} will end now ({fmtTime(nowTime)}) instead of {fmtTime(r.end)}. The rest of
            the time becomes free for others, and your booking stays in your history as used.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not yet</AlertDialogCancel>
          <AlertDialogAction onClick={() => end.run(r.id)}>Free the room</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
