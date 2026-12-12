import {
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ClipboardCheck,
  DoorOpen,
  FileBarChart,
  GraduationCap,
  Home,
  LayoutDashboard,
  ListChecks,
  MonitorPlay,
  ScrollText,
  Server,
  Users,
} from "lucide-react";
import type { Role } from "@/types/domain";

export interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
  mobile?: boolean;
}

export const PUBLIC_NAV: NavItem[] = [
  { href: "/", label: "Vacant now", icon: DoorOpen, mobile: true },
  { href: "/rooms", label: "Find a room", icon: Building2, mobile: true },
  { href: "/schedule", label: "Schedules", icon: CalendarDays, mobile: true },
  { href: "/board", label: "Room board", icon: MonitorPlay },
];

export const FACULTY_NAV: NavItem[] = [
  { href: "/faculty", label: "My day", icon: Home, mobile: true },
  { href: "/faculty/reserve", label: "Reserve a room", icon: CalendarPlus, mobile: true },
  { href: "/faculty/reservations", label: "My reservations", icon: ListChecks },
];

export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, mobile: true },
  { href: "/admin/requests", label: "Requests", icon: ClipboardCheck, mobile: true },
  { href: "/admin/classes", label: "Regular schedules", icon: CalendarClock },
  { href: "/admin/rooms", label: "Rooms", icon: Building2 },
  { href: "/admin/academics", label: "Sections & subjects", icon: GraduationCap },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/calendar", label: "Holidays & blocks", icon: CalendarDays },
  { href: "/admin/reports", label: "Reports", icon: FileBarChart },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText },
  { href: "/admin/system", label: "System", icon: Server },
];

export function mobileNav(role: Role | "guest" | undefined): NavItem[] {
  if (role === "admin") return [PUBLIC_NAV[0], ...ADMIN_NAV.filter((n) => n.mobile), PUBLIC_NAV[2]];
  if (role === "faculty") return [PUBLIC_NAV[0], ...FACULTY_NAV.filter((n) => n.mobile), PUBLIC_NAV[2]];
  return PUBLIC_NAV.filter((n) => n.mobile);
}
