import { describe, expect, it } from "vitest";
import { canOpenPath } from "./rbac";

describe("canOpenPath", () => {
  it("keeps faculty out of admin pages", () => {
    expect(canOpenPath("faculty", "/admin")).toBe(false);
    expect(canOpenPath("faculty", "/admin/requests")).toBe(false);
    expect(canOpenPath("faculty", "/faculty/reserve")).toBe(true);
    expect(canOpenPath("faculty", "/rooms")).toBe(true);
  });

  it("lets admins open every area", () => {
    expect(canOpenPath("admin", "/admin/rooms")).toBe(true);
    expect(canOpenPath("admin", "/faculty")).toBe(true);
  });

  it("rejects links to other sites", () => {
    expect(canOpenPath("admin", "//example.com")).toBe(false);
    expect(canOpenPath("admin", "https://example.com")).toBe(false);
  });

  it("does not confuse similar paths", () => {
    expect(canOpenPath("faculty", "/administration")).toBe(true);
  });
});
