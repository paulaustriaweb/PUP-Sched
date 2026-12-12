"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/security/session";
import type { Role } from "@/types/domain";

/** Security layer: client-side route guard. */
export function RequireRole({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (session === null) router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [session, router, path]);

  if (session === undefined || session === null) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (!roles.includes(session.role)) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-xl border bg-card p-8 text-center">
        <ShieldAlert className="mx-auto size-10 text-primary" />
        <h1 className="mt-3 text-lg font-semibold">This page isn&apos;t for your role</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          You&apos;re signed in as {session.role}. This area is for {roles.join(" / ")} accounts.
        </p>
        <Button asChild className="mt-4">
          <Link href="/">Back to vacant rooms</Link>
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}
