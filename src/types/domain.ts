// Domain model for PUP-Sched.
// Times are "HH:mm" (24h), dates are "YYYY-MM-DD", days are 1 = Monday … 6 = Saturday.

export type Role = "admin" | "faculty" | "student";
export type FacultyType = "regular" | "part_time";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Exclude<Role, "student">;
  facultyType?: FacultyType;
  department?: string;
  passwordHash: string;
  active: boolean;
}

export interface Building {
  id: string;
  code: string;
  name: string;
}

export type RoomType =
  | "lecture"
  | "computer_lab"
  | "specialized_lab"
  | "avr"
  | "hall"
  | "court"
  | "other";

export interface Room {
  id: string;
  buildingId: string;
  floor: number;
  code: string;
  name: string;
  type: RoomType;
  capacity: number;
  features: string[];
  status: "available" | "maintenance";
}

export interface Term {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  active: boolean;
}

export interface Section {
  id: string;
  program: string;
  year: number;
  block: number;
  label: string;
  size: number;
}

export interface Subject {
  id: string;
  code: string;
  title: string;
  units: number;
  kind: "lecture" | "lab";
}

/** A regular (semester-long) class meeting. Priority 1. */
export interface ClassSchedule {
  id: string;
  termId: string;
  subjectId: string;
  sectionId: string;
  facultyId: string;
  roomId: string;
  day: number;
  start: string;
  end: string;
}

/** Faculty released (did not hold) a regular class on a given date. */
export interface ClassException {
  id: string;
  classScheduleId: string;
  date: string;
  type: "cancelled";
  reason: string;
  createdBy: string;
  createdAt: string;
}

export type ReservationPurpose =
  | "exam"
  | "makeup"
  | "consultation"
  | "meeting"
  | "event"
  | "other";

export type ReservationStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "bumped";

/** A one-time room reservation. Priority 2. */
export interface Reservation {
  id: string;
  roomId: string;
  requesterId: string;
  date: string;
  start: string;
  end: string;
  purpose: ReservationPurpose;
  title: string;
  attendees: number;
  notes?: string;
  status: ReservationStatus;
  checkedInAt?: string;
  /** Set when the faculty member finished early: the end time they had booked. */
  bookedEnd?: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  createdAt: string;
}

export type BlockType = "holiday" | "suspension" | "maintenance" | "event";

/** Admin calendar block. Overrides everything in its scope. */
export interface CalendarBlock {
  id: string;
  scope: "campus" | "room";
  roomId?: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  type: BlockType;
  title: string;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  body: string;
  link?: string;
  channel: "in_app" | "email_sim" | "sms_sim";
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  action: string;
  entity: string;
  entityId?: string;
  details?: string;
  at: string;
}

export interface Settings {
  autoApproveMakeup: boolean;
  checkInGraceMinutes: number;
  maxReservationHours: number;
  advanceBookingDays: number;
  dayStart: string;
  dayEnd: string;
  slotMinutes: number;
  /** ISO string of the simulated "now" at the moment it was set. */
  simulatedNow?: string;
  /** Real Date.now() when simulatedNow was set, so the demo clock keeps ticking. */
  simulatedSetAt?: number;
}

export interface Db {
  users: User[];
  buildings: Building[];
  rooms: Room[];
  terms: Term[];
  sections: Section[];
  subjects: Subject[];
  classes: ClassSchedule[];
  classExceptions: ClassException[];
  reservations: Reservation[];
  blocks: CalendarBlock[];
  notifications: Notification[];
  audit: AuditLog[];
  settings: Settings;
}

export type CollectionName = Exclude<keyof Db, "settings">;

export type RoomState =
  | "vacant"
  | "in_class"
  | "reserved"
  | "released"
  | "blocked"
  | "unclaimed";

/** Anything occupying a room for a time range on a specific date. */
export interface Occupancy {
  roomId: string;
  start: string;
  end: string;
  kind: "class" | "reservation" | "pending" | "block" | "released";
  title: string;
  subtitle?: string;
  refId: string;
  personId?: string;
}

export interface RoomStatus {
  state: RoomState;
  occupancy?: Occupancy;
  /** When the current state ends (HH:mm), if occupied. */
  until?: string;
  /** Next time the room is occupied today, if currently vacant. */
  nextBusyAt?: string;
  /** Next time the room is free today, if currently occupied. */
  nextFreeAt?: string;
}
