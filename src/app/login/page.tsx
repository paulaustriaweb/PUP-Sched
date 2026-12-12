"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, GraduationCap, Loader2, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/layout/logo";
import { useAction } from "@/hooks/use-action";
import { login } from "@/services/userService";
import { canOpenPath } from "@/security/rbac";
import { DEMO_PASSWORD } from "@/infrastructure/config";

const DEMO_ACCOUNTS = [
  { email: "admin@pupsched.demo", label: "Scheduling office", hint: "Admin", icon: ShieldCheck },
  { email: "faculty@pupsched.demo", label: "Prof. Ramon dela Cruz", hint: "Faculty · regular", icon: UserRound },
  { email: "parttime@pupsched.demo", label: "Prof. Angela Reyes", hint: "Faculty · part-time", icon: UserRound },
];

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const action = useAction(login, {
    success: (u) => `Welcome, ${u.name}`,
    onSuccess: (u) => {
      // Go back to the page that asked for login, but only if this role may open it.
      const next = params.get("next");
      const home = u.role === "admin" ? "/admin" : "/faculty";
      router.push(next && canOpenPath(u.role, next) ? next : home);
    },
  });

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Log in</h1>
      <p className="mt-1 text-sm text-muted-foreground">For faculty and the scheduling office.</p>
      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          action.run(email, password);
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {action.error && (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {action.error.title}
          </p>
        )}
        <Button type="submit" className="h-10 w-full" disabled={action.pending}>
          {action.pending && <Loader2 className="animate-spin" />} Log in
        </Button>
      </form>

      <div className="mt-8">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Demo accounts</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Password for all: <code className="rounded bg-muted px-1 py-0.5 font-mono">{DEMO_PASSWORD}</code>
        </p>
        <div className="mt-3 space-y-2">
          {DEMO_ACCOUNTS.map((a) => (
            <button
              key={a.email}
              type="button"
              disabled={action.pending}
              onClick={() => {
                setEmail(a.email);
                setPassword(DEMO_PASSWORD);
                action.run(a.email, DEMO_PASSWORD);
              }}
              className="flex w-full items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-left text-sm transition hover:border-primary/50 hover:bg-primary/[0.03] disabled:opacity-60"
            >
              <span className="grid size-8 place-items-center rounded-md bg-primary/10 text-primary">
                <a.icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{a.label}</span>
                <span className="block text-xs text-muted-foreground">{a.hint} · {a.email}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex lg:flex-col">
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-gold/10" aria-hidden />
        <div className="absolute -bottom-32 -left-16 size-80 rounded-full bg-gold/10" aria-hidden />
        <Logo />
        <div className="relative mt-auto max-w-md">
          <p className="text-3xl font-semibold tracking-tight text-balance">Know which rooms are free, before you walk the halls.</p>
          <ul className="mt-6 space-y-2 text-sm text-sidebar-foreground/85">
            <li>• Regular class schedules always come first.</li>
            <li>• Faculty reserve any free slot for make-up classes, consultations and exams.</li>
            <li>• Not holding class? Release the room so others can use it.</li>
          </ul>
        </div>
        <p className="relative mt-10 text-xs text-sidebar-foreground/60">Prototype for PUP San Juan Campus · demo data only</p>
      </aside>
      <main className="flex flex-col px-6 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href="/">
              <ArrowLeft /> Vacant rooms
            </Link>
          </Button>
          <Logo className="text-foreground lg:hidden" subtitle={false} />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center py-10">
          <Suspense>
            <LoginForm />
          </Suspense>
          <div className="mt-10 flex w-full max-w-sm items-start gap-3 rounded-lg bg-muted p-3 text-sm">
            <GraduationCap className="mt-0.5 size-4 shrink-0 text-primary" />
            <p>
              <span className="font-medium">Student?</span> You don&apos;t need an account.{" "}
              <Link href="/" className="text-primary underline underline-offset-2">
                See vacant rooms
              </Link>{" "}
              or{" "}
              <Link href="/schedule" className="text-primary underline underline-offset-2">
                your section&apos;s schedule
              </Link>
              .
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
