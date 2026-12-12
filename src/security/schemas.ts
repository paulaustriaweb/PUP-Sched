// Security layer: input validation for every write that goes through the gateway.

import { z } from "zod";
import { PROGRAMS } from "@/lib/programs";

const time = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:mm");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const reservationSchema = z.object({
  roomId: z.string().min(1, "Choose a room"),
  date,
  start: time,
  end: time,
  purpose: z.enum(["exam", "makeup", "consultation", "meeting", "event", "other"]),
  title: z.string().trim().min(3, "Add a short title").max(80),
  attendees: z.coerce.number().int().min(1, "At least 1 person").max(500),
  notes: z.string().trim().max(300).optional(),
});
export type ReservationForm = z.infer<typeof reservationSchema>;

export const roomSchema = z.object({
  code: z.string().trim().min(1).max(12),
  name: z.string().trim().min(2).max(60),
  floor: z.coerce.number().int().min(1).max(10),
  type: z.enum(["lecture", "computer_lab", "specialized_lab", "avr", "hall", "court", "other"]),
  capacity: z.coerce.number().int().min(1).max(1000),
  features: z.array(z.string()),
  status: z.enum(["available", "maintenance"]),
});
export type RoomForm = z.infer<typeof roomSchema>;

export const classSchema = z.object({
  subjectId: z.string().min(1, "Choose a subject"),
  sectionId: z.string().min(1, "Choose a section"),
  facultyId: z.string().min(1, "Choose a faculty member"),
  roomId: z.string().min(1, "Choose a room"),
  day: z.coerce.number().int().min(1).max(6),
  start: time,
  end: time,
});
export type ClassForm = z.infer<typeof classSchema>;

export const userSchema = z.object({
  name: z.string().trim().min(3).max(80),
  email: z.string().trim().email(),
  role: z.enum(["admin", "faculty"]),
  facultyType: z.enum(["regular", "part_time"]).optional(),
  department: z.string().trim().max(80).optional(),
  active: z.boolean(),
});
export type UserForm = z.infer<typeof userSchema>;

export const blockSchema = z.object({
  scope: z.enum(["campus", "room"]),
  roomId: z.string().optional(),
  startDate: date,
  endDate: date,
  startTime: time.optional(),
  endTime: time.optional(),
  type: z.enum(["holiday", "suspension", "maintenance", "event"]),
  title: z.string().trim().min(3).max(80),
});
export type BlockForm = z.infer<typeof blockSchema>;

export const sectionSchema = z.object({
  program: z.enum(PROGRAMS.map((p) => p.code) as [string, ...string[]], { message: "Choose one of the campus programs." }),
  year: z.coerce.number().int().min(1).max(5),
  block: z.coerce.number().int().min(1).max(20),
  size: z.coerce.number().int().min(1).max(100),
});

export const subjectSchema = z.object({
  code: z.string().trim().min(3).max(20),
  title: z.string().trim().min(3).max(100),
  units: z.coerce.number().int().min(1).max(6),
  kind: z.enum(["lecture", "lab"]),
});
