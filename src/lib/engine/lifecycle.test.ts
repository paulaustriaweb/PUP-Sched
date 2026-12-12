import { describe, expect, it } from "vitest";
import { canCancel, canEndEarly, reservationPhase } from "./lifecycle";

const r = { date: "2027-01-04", start: "14:00", end: "17:00", status: "approved" as const };

describe("reservation lifecycle", () => {
  it("knows before, during and after", () => {
    expect(reservationPhase(r, "2027-01-03", "15:00")).toBe("before");
    expect(reservationPhase(r, "2027-01-04", "14:00")).toBe("before");
    expect(reservationPhase(r, "2027-01-04", "15:30")).toBe("during");
    expect(reservationPhase(r, "2027-01-04", "17:00")).toBe("after");
  });

  it("allows cancelling an approved booking only before it starts", () => {
    expect(canCancel(r, "2027-01-04", "07:01")).toBe(true);
    expect(canCancel(r, "2027-01-04", "15:00")).toBe(false);
    expect(canCancel(r, "2027-01-04", "18:00")).toBe(false);
  });

  it("offers ending early only while an approved booking is in progress", () => {
    expect(canEndEarly(r, "2027-01-04", "07:01")).toBe(false);
    expect(canEndEarly(r, "2027-01-04", "15:00")).toBe(true);
    expect(canEndEarly({ ...r, status: "pending" }, "2027-01-04", "15:00")).toBe(false);
    expect(canEndEarly(r, "2027-01-04", "17:30")).toBe(false);
  });

  it("lets a pending request be withdrawn until its time is over", () => {
    expect(canCancel({ ...r, status: "pending" }, "2027-01-04", "15:00")).toBe(true);
    expect(canCancel({ ...r, status: "pending" }, "2027-01-04", "17:30")).toBe(false);
  });
});
