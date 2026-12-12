"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Field, SelectField } from "@/components/common/fields";
import { Confirm } from "@/components/common/confirm";
import { PageHeader, PageSkeleton } from "@/components/common/page-header";
import { useDb, useNow } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { deleteRoom, FEATURE_OPTIONS, ROOM_TYPE_LABEL, saveRoom, setRoomStatus } from "@/services/roomService";
import { weekUtilization } from "@/lib/engine/utilization";
import type { RoomForm } from "@/security/schemas";
import type { Room } from "@/types/domain";

const EMPTY: RoomForm = { code: "", name: "", floor: 1, type: "lecture", capacity: 40, features: ["whiteboard"], status: "available" };

export default function AdminRoomsPage() {
  const db = useDb();
  const now = useNow();
  const [editing, setEditing] = useState<{ id: string | null; form: RoomForm } | null>(null);
  const save = useAction((id: string | null, f: RoomForm) => saveRoom(id, f), { success: "Room saved.", onSuccess: () => setEditing(null) });
  const status = useAction(setRoomStatus);
  const remove = useAction(deleteRoom, { success: "Room deleted." });
  const util = useMemo(() => (db && now ? new Map(weekUtilization(db, now.today).map((u) => [u.roomId, u])) : new Map()), [db, now]);
  if (!db || !now) return <PageSkeleton />;

  const open = (r?: Room) =>
    setEditing(
      r
        ? { id: r.id, form: { code: r.code, name: r.name, floor: r.floor, type: r.type, capacity: r.capacity, features: r.features, status: r.status } }
        : { id: null, form: EMPTY },
    );
  const f = editing?.form;
  const set = (patch: Partial<RoomForm>) => editing && setEditing({ ...editing, form: { ...editing.form, ...patch } });
  const rooms = [...db.rooms].sort((a, b) => a.floor - b.floor || a.code.localeCompare(b.code));

  return (
    <div>
      <PageHeader
        title="Rooms"
        description={`${db.rooms.length} rooms · ${db.rooms.filter((r) => r.status === "maintenance").length} under maintenance. Turning maintenance on blocks the room from every schedule.`}
        actions={
          <Button onClick={() => open()}>
            <Plus /> Add room
          </Button>
        }
      />
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Room</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="text-right">Seats</TableHead>
              <TableHead className="hidden md:table-cell">Features</TableHead>
              <TableHead className="w-40">Used this week</TableHead>
              <TableHead>Available</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rooms.map((r) => {
              const u = util.get(r.id);
              return (
                <TableRow key={r.id}>
                  <TableCell>
                    <Link href={`/rooms/${r.id}`} className="font-medium hover:underline">
                      {r.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {r.code} · Floor {r.floor}
                    </p>
                  </TableCell>
                  <TableCell>{ROOM_TYPE_LABEL[r.type]}</TableCell>
                  <TableCell className="text-right tabular">{r.capacity}</TableCell>
                  <TableCell className="hidden max-w-56 truncate text-xs text-muted-foreground capitalize md:table-cell">{r.features.join(", ")}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Progress value={u?.percent ?? 0} className="h-1.5" aria-label={`${u?.percent ?? 0}% used`} />
                      <span className="w-9 text-right text-xs tabular">{u?.percent ?? 0}%</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={r.status === "available"}
                      disabled={status.pending}
                      onCheckedChange={(on) => status.run(r.id, on ? "available" : "maintenance")}
                      aria-label={`${r.name} available`}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" aria-label={`Edit ${r.name}`} onClick={() => open(r)}>
                        <Pencil />
                      </Button>
                      <Confirm
                        title={`Delete ${r.name}?`}
                        description="Only rooms without regular classes or upcoming reservations can be deleted."
                        onConfirm={() => remove.run(r.id)}
                      >
                        <Button size="icon" variant="ghost" aria-label={`Delete ${r.name}`}>
                          <Trash2 />
                        </Button>
                      </Confirm>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit room" : "Add room"}</DialogTitle>
          </DialogHeader>
          {f && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Code" htmlFor="rm-code">
                <Input id="rm-code" value={f.code} onChange={(e) => set({ code: e.target.value })} placeholder="e.g. 305" />
              </Field>
              <Field label="Name" htmlFor="rm-name">
                <Input id="rm-name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Room 305" />
              </Field>
              <Field label="Floor" htmlFor="rm-floor">
                <Input id="rm-floor" type="number" min={1} value={f.floor} onChange={(e) => set({ floor: Number(e.target.value) })} />
              </Field>
              <Field label="Seats" htmlFor="rm-cap">
                <Input id="rm-cap" type="number" min={1} value={f.capacity} onChange={(e) => set({ capacity: Number(e.target.value) })} />
              </Field>
              <Field label="Type" htmlFor="rm-type" className="sm:col-span-2">
                <SelectField
                  id="rm-type"
                  value={f.type}
                  onChange={(v) => set({ type: v as RoomForm["type"] })}
                  options={Object.entries(ROOM_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
                />
              </Field>
              <fieldset className="sm:col-span-2">
                <legend className="mb-1.5 text-sm font-medium">Features</legend>
                <div className="flex flex-wrap gap-1.5">
                  {FEATURE_OPTIONS.map((x) => {
                    const on = f.features.includes(x);
                    return (
                      <Button
                        key={x}
                        size="xs"
                        type="button"
                        variant={on ? "default" : "outline"}
                        aria-pressed={on}
                        className="capitalize"
                        onClick={() => set({ features: on ? f.features.filter((y) => y !== x) : [...f.features, x] })}
                      >
                        {x}
                      </Button>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button disabled={save.pending} onClick={() => editing && save.run(editing.id, editing.form)}>
              Save room
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
