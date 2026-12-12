// Integration layer: the mock API gateway. Every write in the app goes through `call()`:
//   simulated network latency → session check → permission check → service → audit log → event.
// Swapping in a real backend later means replacing this file and the data layer only.

import { ZodError } from "zod";
import { MOCK_LATENCY } from "@/infrastructure/config";
import { getSession } from "@/security/session";
import { can, type Permission } from "@/security/rbac";
import { record } from "@/security/audit";
import { eventBus, type AppEvent } from "./eventBus";
import { registerNotificationHandlers } from "./notifications";
import type { Role } from "@/types/domain";

export class GatewayError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409,
    message: string,
    public details: string[] = [],
  ) {
    super(message);
  }
}

export interface Actor {
  id: string;
  role: Role | "guest";
  name: string;
}

interface CallOptions<T> {
  action: string;
  entity: string;
  perm?: Permission;
  /** Describe the result for the audit log; return null to skip auditing. */
  audit?: (result: NoInfer<T>) => { entityId?: string; details?: string } | null;
  events?: (result: NoInfer<T>) => AppEvent[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function call<T>(opts: CallOptions<T>, fn: (actor: Actor) => T | Promise<T>): Promise<T> {
  registerNotificationHandlers();
  const [min, max] = MOCK_LATENCY;
  await sleep(min + Math.random() * (max - min));

  const session = getSession();
  const actor: Actor = session
    ? { id: session.userId, role: session.role, name: session.name }
    : { id: "guest", role: "guest", name: "Guest" };

  if (opts.perm) {
    if (!session) throw new GatewayError(401, "Please log in first.");
    if (!can(actor.role, opts.perm)) throw new GatewayError(403, "You don't have permission to do that.");
  }

  let result: T;
  try {
    result = await fn(actor);
  } catch (err) {
    if (err instanceof ZodError) {
      throw new GatewayError(400, "Some fields need fixing.", err.issues.map((i) => i.message));
    }
    throw err;
  }

  const a = opts.audit ? opts.audit(result) : {};
  if (a) record(actor.id, opts.action, opts.entity, a.entityId, a.details);
  opts.events?.(result).forEach((e) => eventBus.emit(e));
  return result;
}

export function errorMessage(err: unknown): { title: string; details: string[] } {
  if (err instanceof GatewayError) return { title: err.message, details: err.details };
  if (err instanceof Error) return { title: err.message, details: [] };
  return { title: "Something went wrong.", details: [] };
}
