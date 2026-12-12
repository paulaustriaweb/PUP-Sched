// Security layer: role-based permissions. Students/guests need no account.

import type { Role } from "@/types/domain";

export type Permission =
  | "reservation:create"
  | "reservation:own"
  | "class:release"
  | "reservation:decide"
  | "room:manage"
  | "class:manage"
  | "academics:manage"
  | "user:manage"
  | "calendar:manage"
  | "report:view"
  | "audit:view"
  | "system:manage"
  | "notification:read";

const FACULTY: Permission[] = ["reservation:create", "reservation:own", "class:release", "notification:read"];

export const PERMISSIONS: Record<Role | "guest", Permission[]> = {
  guest: [],
  student: [],
  faculty: FACULTY,
  admin: [
    ...FACULTY,
    "reservation:decide",
    "room:manage",
    "class:manage",
    "academics:manage",
    "user:manage",
    "calendar:manage",
    "report:view",
    "audit:view",
    "system:manage",
  ],
};

export function can(role: Role | "guest" | undefined, perm: Permission): boolean {
  return PERMISSIONS[role ?? "guest"].includes(perm);
}
