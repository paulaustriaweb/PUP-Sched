"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Field, SelectField } from "@/components/common/fields";
import { PageHeader, PageSkeleton } from "@/components/common/page-header";
import { useDb } from "@/hooks/use-db";
import { useAction } from "@/hooks/use-action";
import { createUser, updateUser } from "@/services/userService";
import { DEMO_PASSWORD } from "@/infrastructure/config";
import type { UserForm } from "@/security/schemas";
import type { User } from "@/types/domain";

const EMPTY: UserForm = { name: "", email: "", role: "faculty", facultyType: "regular", department: "", active: true };

export default function AdminUsersPage() {
  const db = useDb();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; form: UserForm } | null>(null);
  const save = useAction(
    (id: string | null, f: UserForm) => (id ? updateUser(id, f) : createUser(f)),
    { success: "Account saved.", onSuccess: () => setEditing(null) },
  );
  const toggle = useAction((u: User, active: boolean) =>
    updateUser(u.id, { name: u.name, email: u.email, role: u.role, facultyType: u.facultyType, department: u.department, active }),
  );
  if (!db) return <PageSkeleton />;

  const load = (id: string) => db.classes.filter((c) => c.facultyId === id).length;
  const users = db.users
    .filter((u) => `${u.name} ${u.email} ${u.department}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
  const f = editing?.form;
  const set = (patch: Partial<UserForm>) => editing && setEditing({ ...editing, form: { ...editing.form, ...patch } });
  const open = (u?: User) =>
    setEditing(
      u
        ? { id: u.id, form: { name: u.name, email: u.email, role: u.role, facultyType: u.facultyType, department: u.department ?? "", active: u.active } }
        : { id: null, form: EMPTY },
    );

  return (
    <div>
      <PageHeader
        title="Users"
        description="Faculty and scheduling-office accounts. Students don't need accounts."
        actions={
          <>
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or department" className="w-60" aria-label="Search users" />
            <Button onClick={() => open()}>
              <Plus /> Add account
            </Button>
          </>
        }
      />
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="hidden md:table-cell">Department</TableHead>
              <TableHead className="text-right">Classes / week</TableHead>
              <TableHead>Active</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id} className={u.active ? "" : "opacity-60"}>
                <TableCell>
                  <p className="font-medium">{u.name}</p>
                  <p className="text-xs text-muted-foreground">{u.email}</p>
                </TableCell>
                <TableCell>
                  {u.role === "admin" ? (
                    <span className="rounded-full bg-gold/25 px-2 py-0.5 text-xs font-medium text-gold-foreground">Admin</span>
                  ) : (
                    <span className="text-sm">Faculty · {u.facultyType === "part_time" ? "part-time" : "regular"}</span>
                  )}
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{u.department}</TableCell>
                <TableCell className="text-right tabular">{u.role === "faculty" ? load(u.id) : "—"}</TableCell>
                <TableCell>
                  <Switch checked={u.active} onCheckedChange={(on) => toggle.run(u, on)} aria-label={`${u.name} active`} />
                </TableCell>
                <TableCell>
                  <Button size="icon" variant="ghost" aria-label={`Edit ${u.name}`} onClick={() => open(u)}>
                    <Pencil />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit account" : "Add account"}</DialogTitle>
            {!editing?.id && (
              <DialogDescription>
                New accounts use the demo password <code className="font-mono">{DEMO_PASSWORD}</code> (prototype only).
              </DialogDescription>
            )}
          </DialogHeader>
          {f && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name" htmlFor="u-name" className="sm:col-span-2">
                <Input id="u-name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Prof. Juan Santos" />
              </Field>
              <Field label="Email" htmlFor="u-email" className="sm:col-span-2">
                <Input id="u-email" type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} />
              </Field>
              <Field label="Role" htmlFor="u-role">
                <SelectField
                  id="u-role"
                  value={f.role}
                  onChange={(v) => set({ role: v as UserForm["role"] })}
                  options={[
                    { value: "faculty", label: "Faculty" },
                    { value: "admin", label: "Admin (scheduling office)" },
                  ]}
                />
              </Field>
              {f.role === "faculty" && (
                <Field label="Faculty type" htmlFor="u-type">
                  <SelectField
                    id="u-type"
                    value={f.facultyType ?? "regular"}
                    onChange={(v) => set({ facultyType: v as UserForm["facultyType"] })}
                    options={[
                      { value: "regular", label: "Regular / full-time" },
                      { value: "part_time", label: "Part-time" },
                    ]}
                  />
                </Field>
              )}
              <Field label="Department" htmlFor="u-dept" className="sm:col-span-2">
                <Input id="u-dept" value={f.department ?? ""} onChange={(e) => set({ department: e.target.value })} />
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button disabled={save.pending} onClick={() => editing && save.run(editing.id, editing.form)}>
              Save account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
