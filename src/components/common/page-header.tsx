import Link from "next/link";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-5 flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground text-pretty">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed bg-card px-6 py-12 text-center">
      <Icon className="size-9 text-muted-foreground" aria-hidden />
      <p className="mt-3 font-medium">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  href,
  cta = "View",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "default" | "vacant" | "class" | "pending" | "reserved";
  /** Drill-down page; makes the whole card a link. */
  href?: string;
  cta?: string;
}) {
  const tones = {
    default: "bg-muted-foreground/40",
    vacant: "bg-vacant",
    class: "bg-class",
    pending: "bg-pending",
    reserved: "bg-reserved",
  };
  const cls = cn(
    "group block w-full rounded-xl border bg-card px-4 pt-3.5 pb-4 text-left",
    href &&
      "cursor-pointer transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
  );
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className={cn("block h-0.5 w-8 rounded-full", tones[tone])} aria-hidden />
        {href && <span className="text-xs text-muted-foreground group-hover:text-primary">{cta} →</span>}
      </span>
      <span className="mt-3 block text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
      <span className="mt-1 block text-3xl font-semibold tracking-tight tabular">{value}</span>
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={cls}>
        {body}
      </Link>
    );
  }
  return <div className={cls}>{body}</div>;
}

export function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-64 rounded-md bg-muted" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-24 rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-64 rounded-xl bg-muted" />
    </div>
  );
}
