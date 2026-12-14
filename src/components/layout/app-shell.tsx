"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FlaskConical, LogIn, LogOut, UserRound } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useSession } from "@/security/session";
import { useDb } from "@/hooks/use-db";
import { logout } from "@/services/userService";
import { ADMIN_NAV, FACULTY_NAV, PUBLIC_NAV, mobileNav, type NavItem } from "./nav";
import { Logo } from "./logo";
import { DemoClock } from "./demo-clock";
import { NotificationBell } from "./notification-bell";
import { ThemeToggle } from "./theme-toggle";

function isActive(path: string, href: string) {
  if (href === "/" || href === "/admin" || href === "/faculty") return path === href;
  return path === href || path.startsWith(`${href}/`);
}

function NavGroup({ label, items, badges = {} }: { label: string; items: NavItem[]; badges?: Record<string, number> }) {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarGroup>
      <SidebarGroupLabel className="text-muted-foreground">{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.href}>
              <SidebarMenuButton
                asChild
                isActive={isActive(path, item.href)}
                className="text-sidebar-foreground/85 data-[active=true]:bg-sidebar-primary data-[active=true]:font-medium data-[active=true]:text-sidebar-primary-foreground [&>svg]:text-muted-foreground data-[active=true]:[&>svg]:text-primary"
              >
                <Link href={item.href} onClick={() => setOpenMobile(false)}>
                  <item.icon />
                  <span>{item.label}</span>
                </Link>
              </SidebarMenuButton>
              {badges[item.href] ? <SidebarMenuBadge className="rounded-full bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-active/menu-button:text-primary-foreground">{badges[item.href]}</SidebarMenuBadge> : null}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function AppSidebar() {
  const session = useSession();
  const db = useDb();
  const pending = db?.reservations.filter((r) => r.status === "pending").length ?? 0;
  return (
    <Sidebar className="border-r border-sidebar-border">
      <SidebarHeader className="px-3 py-4">
        <Link href="/" aria-label="PUP-Sched home">
          <Logo />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <NavGroup label="Rooms & schedules" items={PUBLIC_NAV} />
        {session?.role === "faculty" && <NavGroup label="Faculty" items={FACULTY_NAV} />}
        {session?.role === "admin" && (
          <>
            <NavGroup label="Scheduling office" items={ADMIN_NAV} badges={{ "/admin/requests": pending }} />
            <NavGroup label="My reservations" items={FACULTY_NAV.slice(1)} />
          </>
        )}
      </SidebarContent>
      <SidebarFooter className="p-3">
        <SidebarUser />
        <p className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
          <FlaskConical className="size-3" /> Prototype · demo data only
        </p>
      </SidebarFooter>
    </Sidebar>
  );
}

function initialsOf(name: string) {
  return name
    .replace(/^Prof\.\s*/, "")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
}

const ROLE_LINE = {
  admin: "Administrator",
  regular: "Faculty · Regular",
  part_time: "Faculty · Part-time",
} as const;

/** Who is signed in, shown at the bottom of the sidebar. */
function SidebarUser() {
  const session = useSession();
  const db = useDb();
  const router = useRouter();
  const { setOpenMobile } = useSidebar();
  if (session === undefined) return <div className="h-14" />;
  if (!session)
    return (
      <div className="flex items-center gap-2.5 rounded-xl bg-secondary p-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-muted-foreground">
          <UserRound className="size-4" />
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-sm font-medium">Guest</span>
          <span className="block truncate text-xs text-muted-foreground">Not logged in</span>
        </span>
        <Button asChild size="xs" onClick={() => setOpenMobile(false)}>
          <Link href="/login">Log in</Link>
        </Button>
      </div>
    );
  const user = db?.users.find((u) => u.id === session.userId);
  const roleLine = session.role === "admin" ? ROLE_LINE.admin : ROLE_LINE[user?.facultyType ?? "regular"];
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-secondary p-2.5">
      <Link
        href={session.role === "admin" ? "/admin" : "/faculty"}
        onClick={() => setOpenMobile(false)}
        className="flex min-w-0 flex-1 items-center gap-2.5"
        title={`${session.name} · My dashboard`}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
          {initialsOf(session.name)}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-medium">{session.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{roleLine}</span>
        </span>
      </Link>
      <Button
        variant="ghost"
        size="icon-sm"
        className="shrink-0 text-muted-foreground"
        aria-label="Log out"
        title="Log out"
        onClick={() => {
          logout();
          setOpenMobile(false);
          router.push("/");
        }}
      >
        <LogOut />
      </Button>
    </div>
  );
}

function UserMenu() {
  const session = useSession();
  const router = useRouter();
  if (session === undefined) return <div className="size-8" />;
  if (!session)
    return (
      <Button asChild size="sm">
        <Link href="/login">
          <LogIn /> Faculty / Admin login
        </Link>
      </Button>
    );
  const initials = initialsOf(session.name);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full bg-primary text-primary-foreground hover:bg-primary/85 hover:text-primary-foreground" aria-label="Account menu">
          <span className="text-xs font-semibold">{initials}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>
          <p className="truncate font-medium">{session.name}</p>
          <p className="text-xs font-normal text-muted-foreground capitalize">{session.role}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={session.role === "admin" ? "/admin" : "/faculty"}>
            <UserRound /> My dashboard
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            logout();
            router.push("/");
          }}
        >
          <LogOut /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MobileNav() {
  const session = useSession();
  const path = usePathname();
  const items = mobileNav(session?.role);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden no-print" aria-label="Main">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const active = isActive(path, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
                aria-current={active ? "page" : undefined}
              >
                <item.icon className="size-5" />
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const session = useSession();
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-background">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-card/80 px-3 backdrop-blur-xl sm:px-5 no-print">
          <SidebarTrigger className="-ml-1" />
          <Link href="/" className="md:hidden">
            <Logo subtitle={false} className="[&>span:first-child]:size-7" />
          </Link>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <DemoClock />
            <ThemeToggle />
            {session && <NotificationBell userId={session.userId} />}
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-3 pt-5 pb-24 sm:px-6 md:pb-10">{children}</main>
      </SidebarInset>
      <MobileNav />
    </SidebarProvider>
  );
}
