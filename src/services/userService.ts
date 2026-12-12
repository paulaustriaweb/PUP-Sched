// Application layer — User Management Service.

import { call, GatewayError, type Actor } from "@/integration/gateway";
import { newId, users } from "@/data/repositories";
import { userSchema, type UserForm } from "@/security/schemas";
import { endSession, getSession, sha256, startSession, verifyCredentials } from "@/security/session";
import { record } from "@/security/audit";
import { DEMO_PASSWORD } from "@/infrastructure/config";

export async function login(email: string, password: string) {
  return call({ action: "login", entity: "session", audit: () => null }, async () => {
    try {
      const user = await verifyCredentials(email, password);
      startSession(user);
      record(user.id, "login", "session", user.id);
      return user;
    } catch (err) {
      throw new GatewayError(401, err instanceof Error ? err.message : "Login failed.");
    }
  });
}

export function logout() {
  const s = getSession();
  if (s) record(s.userId, "logout", "session", s.userId);
  endSession();
}

export async function createUser(form: UserForm) {
  return call(
    {
      perm: "user:manage",
      action: "user.create",
      entity: "user",
      audit: (u) => ({ entityId: u.id, details: `${u.name} (${u.role})` }),
    },
    async () => {
      const data = userSchema.parse(form);
      if (users.list().some((u) => u.email.toLowerCase() === data.email.toLowerCase())) {
        throw new GatewayError(409, "That email is already used by another account.");
      }
      return users.insert({
        id: newId(data.role === "admin" ? "adm" : "fac"),
        ...data,
        facultyType: data.role === "faculty" ? (data.facultyType ?? "regular") : undefined,
        passwordHash: await sha256(DEMO_PASSWORD),
      });
    },
  );
}

export async function updateUser(id: string, form: UserForm) {
  return call(
    { perm: "user:manage", action: "user.update", entity: "user", audit: (u) => ({ entityId: u.id, details: u.name }) },
    (actor: Actor) => {
      const data = userSchema.parse(form);
      if (id === actor.id && (!data.active || data.role !== "admin")) {
        throw new GatewayError(409, "You can't deactivate or demote your own account.");
      }
      if (users.list().some((u) => u.id !== id && u.email.toLowerCase() === data.email.toLowerCase())) {
        throw new GatewayError(409, "That email is already used by another account.");
      }
      return users.update(id, { ...data, facultyType: data.role === "faculty" ? data.facultyType : undefined });
    },
  );
}
