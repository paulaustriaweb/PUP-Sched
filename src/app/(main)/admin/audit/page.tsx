"use client";

import { useState } from "react";
import { format } from "date-fns";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SelectField } from "@/components/common/fields";
import { PageHeader, PageSkeleton } from "@/components/common/page-header";
import { useDb } from "@/hooks/use-db";
import { downloadCsv } from "@/integration/csv";

export default function AuditPage() {
  const db = useDb();
  const [q, setQ] = useState("");
  const [entity, setEntity] = useState("all");
  if (!db) return <PageSkeleton />;

  const users = new Map(db.users.map((u) => [u.id, u.name]));
  const who = (id: string) => users.get(id) ?? (id === "system" ? "System" : id === "guest" ? "Guest" : id);
  const entities = Array.from(new Set(db.audit.map((a) => a.entity))).sort();
  const rows = [...db.audit]
    .reverse()
    .filter(
      (a) =>
        (entity === "all" || a.entity === entity) &&
        (!q || `${who(a.actorId)} ${a.action} ${a.details ?? ""}`.toLowerCase().includes(q.toLowerCase())),
    );

  return (
    <div>
      <PageHeader
        title="Audit log"
        description="Every change made through the system: who did it, what, and when. Kept for the last 1,000 actions."
        actions={
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(
                "pup-sched-audit-log.csv",
                rows.map((a) => ({ at: a.at, actor: who(a.actorId), action: a.action, entity: a.entity, entity_id: a.entityId, details: a.details })),
              )
            }
          >
            <Download /> Export CSV
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search person, action or details" className="max-w-xs" aria-label="Search audit log" />
        <div className="w-48">
          <SelectField ariaLabel="Filter by area" value={entity} onChange={setEntity} options={[{ value: "all", label: "All areas" }, ...entities.map((e) => ({ value: e, label: e }))]} />
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, 300).map((a) => (
              <TableRow key={a.id}>
                <TableCell className="whitespace-nowrap text-xs tabular">{format(new Date(a.at), "MMM d, h:mm a")}</TableCell>
                <TableCell className="whitespace-nowrap">{who(a.actorId)}</TableCell>
                <TableCell>
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{a.action}</code>
                </TableCell>
                <TableCell className="max-w-md truncate text-sm text-muted-foreground" title={a.details}>
                  {a.details}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
