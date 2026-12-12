// Demo data for the prototype. Everything here is MOCK data, clearly labeled in the UI.
// Generated deterministically so every reset gives the same timetable.

import type {
  AuditLog,
  Building,
  CalendarBlock,
  ClassException,
  ClassSchedule,
  Db,
  Notification,
  Reservation,
  ReservationPurpose,
  Room,
  Section,
  Settings,
  Subject,
  Term,
  User,
} from "@/types/domain";
import { addDaysKey, dateKey, overlaps, toMinutes, weekdayOf } from "@/lib/time";
import { conflictsInRoom, occupanciesOn } from "@/lib/engine/occupancy";

// sha256("demo1234") — demo accounts only; never use real passwords here.
const DEMO_HASH = "0ead2060b65992dca4769af601a1b3a35ef38cfad2c2c465bb160ea764157c5d";

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const DEFAULT_SETTINGS: Settings = {
  autoApproveMakeup: false,
  checkInGraceMinutes: 15,
  maxReservationHours: 5,
  advanceBookingDays: 14,
  dayStart: "07:00",
  dayEnd: "21:00",
  slotMinutes: 30,
};

const DEPTS = {
  IT: "Information Technology",
  BA: "Business Administration and Entrepreneurship",
  HM: "Hospitality Management",
  PSY: "Psychology",
  ED: "Education",
  GE: "General Education",
} as const;

type DeptKey = keyof typeof DEPTS;

const FACULTY: [string, string, DeptKey, User["facultyType"]][] = [
  ["fac_delacruz", "Prof. Ramon dela Cruz", "IT", "regular"],
  ["fac_reyes", "Prof. Angela Reyes", "IT", "part_time"],
  ["fac_mercado", "Prof. Jose Mercado", "BA", "regular"],
  ["fac_santos", "Prof. Liza Santos", "HM", "regular"],
  ["fac_bautista", "Prof. Mark Bautista", "IT", "part_time"],
  ["fac_garcia", "Prof. Carmela Garcia", "ED", "regular"],
  ["fac_navarro", "Prof. Paolo Navarro", "BA", "regular"],
  ["fac_tolentino", "Prof. Grace Tolentino", "ED", "part_time"],
  ["fac_ramos", "Prof. Edwin Ramos", "GE", "regular"],
  ["fac_castillo", "Prof. Joanna Castillo", "GE", "regular"],
  ["fac_valdez", "Prof. Nestor Valdez", "GE", "part_time"],
  ["fac_domingo", "Prof. Rhea Domingo", "PSY", "regular"],
  ["fac_flores", "Prof. Kristine Flores", "IT", "regular"],
  ["fac_lim", "Prof. Arnel Lim", "BA", "part_time"],
  ["fac_sison", "Prof. Daniel Sison", "IT", "regular"],
  ["fac_pascual", "Prof. Marites Pascual", "GE", "regular"],
  ["fac_robles", "Prof. Jerome Robles", "GE", "part_time"],
  ["fac_cruz", "Prof. Annabelle Cruz", "PSY", "regular"],
  ["fac_vergara", "Prof. Lorna Vergara", "HM", "part_time"],
  ["fac_manalo", "Prof. Rafael Manalo", "ED", "regular"],
  ["fac_aquino", "Prof. Bernadette Aquino", "BA", "regular"],
  ["fac_ocampo", "Prof. Victor Ocampo", "HM", "regular"],
];

const DEMO_EMAILS: Record<string, string> = {
  fac_delacruz: "faculty@pupsched.demo",
  fac_reyes: "parttime@pupsched.demo",
};

function buildUsers(): User[] {
  const admin: User = {
    id: "adm_office",
    name: "Campus Scheduling Office",
    email: "admin@pupsched.demo",
    role: "admin",
    department: "Office of the Campus Director",
    passwordHash: DEMO_HASH,
    active: true,
  };
  const faculty = FACULTY.map(([id, name, dept, facultyType]) => ({
    id,
    name,
    email: DEMO_EMAILS[id] ?? `${id.replace("fac_", "")}@pupsched.demo`,
    role: "faculty" as const,
    facultyType,
    department: DEPTS[dept],
    passwordHash: DEMO_HASH,
    active: true,
  }));
  return [admin, ...faculty];
}

function buildRooms(): { buildings: Building[]; rooms: Room[] } {
  const b: Building = { id: "bld_main", code: "MB", name: "Main Building" };
  const r = (
    code: string,
    floor: number,
    type: Room["type"],
    capacity: number,
    features: string[],
    name?: string,
    status: Room["status"] = "available",
  ): Room => ({
    id: `rm_${code.toLowerCase()}`,
    buildingId: b.id,
    floor,
    code,
    name: name ?? `Room ${code}`,
    type,
    capacity,
    features,
    status,
  });
  // 1st floor: department offices (not bookable). 2nd–3rd: classrooms and labs.
  // 4th: Multi-Purpose Hall and covered court.
  // Lecture rooms have no aircon; only the labs do.
  const rooms = [
    r("201", 2, "lecture", 45, ["whiteboard", "projector"]),
    r("202", 2, "lecture", 45, ["whiteboard"]),
    r("203", 2, "lecture", 45, ["whiteboard", "tv"]),
    r("204", 2, "lecture", 50, ["whiteboard", "projector"]),
    r("205", 2, "lecture", 45, ["whiteboard"]),
    r("206", 2, "lecture", 50, ["whiteboard", "tv"]),
    r("CL1", 2, "computer_lab", 40, ["pcs", "projector", "aircon"], "Computer Lab 1"),
    r("CL2", 2, "computer_lab", 40, ["pcs", "projector", "aircon"], "Computer Lab 2"),
    r("301", 3, "lecture", 45, ["whiteboard"]),
    r("302", 3, "lecture", 45, ["whiteboard", "projector"]),
    r("303", 3, "lecture", 45, ["whiteboard", "tv"]),
    r("304", 3, "lecture", 50, ["whiteboard"]),
    r("305", 3, "lecture", 45, ["whiteboard"], undefined, "maintenance"),
    r("306", 3, "lecture", 50, ["whiteboard", "projector"]),
    r("CL3", 3, "computer_lab", 40, ["pcs", "aircon"], "Computer Lab 3"),
    r("HML", 3, "specialized_lab", 35, ["kitchen equipment", "sink", "aircon"], "Hospitality Laboratory"),
    r("MPH", 4, "hall", 250, ["sound system", "stage", "projector"], "Multi-Purpose Hall"),
    r("CRT", 4, "court", 500, ["sound system"], "Covered Court"),
  ];
  return { buildings: [b], rooms };
}

const SUBJECTS: (Subject & { dept: DeptKey; years: number[]; programs: string[] })[] = [
  // General education (shared)
  { id: "sub_mmw", code: "GEED 10053", title: "Mathematics in the Modern World", units: 3, kind: "lecture", dept: "GE", years: [1], programs: ["*"] },
  { id: "sub_rph", code: "GEED 10033", title: "Readings in Philippine History", units: 3, kind: "lecture", dept: "GE", years: [1], programs: ["*"] },
  { id: "sub_pc", code: "GEED 10063", title: "Purposive Communication", units: 3, kind: "lecture", dept: "GE", years: [1, 2], programs: ["*"] },
  { id: "sub_uts", code: "GEED 10023", title: "Understanding the Self", units: 3, kind: "lecture", dept: "GE", years: [2, 3], programs: ["*"] },
  { id: "sub_sts", code: "GEED 10073", title: "Science, Technology and Society", units: 3, kind: "lecture", dept: "GE", years: [2, 3, 4], programs: ["*"] },
  // Information Technology (BSIT, DICT)
  { id: "sub_comp1", code: "COMP 20013", title: "Introduction to Computing", units: 3, kind: "lab", dept: "IT", years: [1], programs: ["BSIT", "DICT"] },
  { id: "sub_prog1", code: "COMP 20023", title: "Computer Programming 1", units: 3, kind: "lab", dept: "IT", years: [1], programs: ["BSIT", "DICT"] },
  { id: "sub_dsa", code: "COMP 20033", title: "Data Structures and Algorithms", units: 3, kind: "lab", dept: "IT", years: [2], programs: ["BSIT"] },
  { id: "sub_im", code: "COMP 20163", title: "Information Management", units: 3, kind: "lab", dept: "IT", years: [2], programs: ["BSIT"] },
  { id: "sub_web", code: "INTE 30033", title: "Web Systems and Technologies", units: 3, kind: "lab", dept: "IT", years: [3], programs: ["BSIT", "DICT"] },
  { id: "sub_net", code: "COMP 20073", title: "Networking 1", units: 3, kind: "lab", dept: "IT", years: [3], programs: ["BSIT"] },
  { id: "sub_cap", code: "INTE 40013", title: "Capstone Project 1", units: 3, kind: "lecture", dept: "IT", years: [3, 4], programs: ["BSIT"] },
  { id: "sub_sia", code: "INTE 40023", title: "Systems Integration and Architecture", units: 3, kind: "lecture", dept: "IT", years: [4], programs: ["BSIT"] },
  { id: "sub_chs", code: "DICT 10013", title: "Computer Hardware Servicing", units: 3, kind: "lab", dept: "IT", years: [1, 2], programs: ["DICT"] },
  { id: "sub_nadm", code: "DICT 20023", title: "Network Administration", units: 3, kind: "lab", dept: "IT", years: [2, 3], programs: ["DICT"] },
  // Business Administration – Financial Management, and Entrepreneurship
  { id: "sub_pom", code: "BUMA 20013", title: "Principles of Management", units: 3, kind: "lecture", dept: "BA", years: [1], programs: ["BSBA-FM", "BSENTREP"] },
  { id: "sub_acc", code: "ACCO 20213", title: "Accounting Principles", units: 3, kind: "lecture", dept: "BA", years: [1, 2], programs: ["BSBA-FM", "BSENTREP"] },
  { id: "sub_fm", code: "FIMA 20013", title: "Financial Management", units: 3, kind: "lecture", dept: "BA", years: [2], programs: ["BSBA-FM"] },
  { id: "sub_bfi", code: "FIMA 30023", title: "Banking and Financial Institutions", units: 3, kind: "lecture", dept: "BA", years: [3], programs: ["BSBA-FM"] },
  { id: "sub_ipm", code: "FIMA 30033", title: "Investment and Portfolio Management", units: 3, kind: "lecture", dept: "BA", years: [3], programs: ["BSBA-FM"] },
  { id: "sub_ebeh", code: "ENTR 20013", title: "Entrepreneurial Behavior", units: 3, kind: "lecture", dept: "BA", years: [1], programs: ["BSENTREP"] },
  { id: "sub_opp", code: "ENTR 20023", title: "Opportunity Seeking", units: 3, kind: "lecture", dept: "BA", years: [2], programs: ["BSENTREP"] },
  { id: "sub_bplan", code: "ENTR 30013", title: "Business Plan Preparation", units: 3, kind: "lecture", dept: "BA", years: [3], programs: ["BSENTREP"] },
  // Hospitality Management
  { id: "sub_kitch", code: "HOSP 10013", title: "Kitchen Essentials and Basic Food Preparation", units: 3, kind: "lab", dept: "HM", years: [1], programs: ["BSHM"] },
  { id: "sub_lodg", code: "HOSP 10023", title: "Fundamentals in Lodging Operations", units: 3, kind: "lecture", dept: "HM", years: [1, 2], programs: ["BSHM"] },
  { id: "sub_bar", code: "HOSP 20013", title: "Bar and Beverage Management", units: 3, kind: "lab", dept: "HM", years: [2], programs: ["BSHM"] },
  { id: "sub_fbs", code: "HOSP 20023", title: "Food and Beverage Service", units: 3, kind: "lab", dept: "HM", years: [2, 3], programs: ["BSHM"] },
  { id: "sub_thm", code: "HOSP 30013", title: "Tourism and Hospitality Marketing", units: 3, kind: "lecture", dept: "HM", years: [3], programs: ["BSHM"] },
  // Psychology
  { id: "sub_ipsy", code: "PSYC 10013", title: "Introduction to Psychology", units: 3, kind: "lecture", dept: "PSY", years: [1], programs: ["BSPSY"] },
  { id: "sub_dev", code: "PSYC 20013", title: "Developmental Psychology", units: 3, kind: "lecture", dept: "PSY", years: [2], programs: ["BSPSY"] },
  { id: "sub_pstat", code: "PSYC 20023", title: "Psychological Statistics", units: 3, kind: "lecture", dept: "PSY", years: [2], programs: ["BSPSY"] },
  { id: "sub_exp", code: "PSYC 30013", title: "Experimental Psychology", units: 3, kind: "lecture", dept: "PSY", years: [3], programs: ["BSPSY"] },
  { id: "sub_pers", code: "PSYC 30023", title: "Theories of Personality", units: 3, kind: "lecture", dept: "PSY", years: [3], programs: ["BSPSY"] },
  // Secondary Education – English
  { id: "sub_tp", code: "EDUC 20013", title: "The Teaching Profession", units: 3, kind: "lecture", dept: "ED", years: [1], programs: ["BSEd-ENG"] },
  { id: "sub_ling", code: "ENGL 20013", title: "Introduction to Linguistics", units: 3, kind: "lecture", dept: "ED", years: [1, 2], programs: ["BSEd-ENG"] },
  { id: "sub_flct", code: "EDUC 20023", title: "Facilitating Learner-Centered Teaching", units: 3, kind: "lecture", dept: "ED", years: [2], programs: ["BSEd-ENG"] },
  { id: "sub_assess", code: "EDUC 30013", title: "Assessment in Learning 1", units: 3, kind: "lecture", dept: "ED", years: [3], programs: ["BSEd-ENG"] },
  { id: "sub_lit", code: "ENGL 30023", title: "Teaching and Assessment of Literature Studies", units: 3, kind: "lecture", dept: "ED", years: [3], programs: ["BSEd-ENG"] },
];

const SECTION_DEFS: [string, number, number, number][] = [
  ["BSIT", 1, 1, 45],
  ["BSIT", 1, 2, 42],
  ["BSIT", 2, 1, 40],
  ["BSIT", 2, 2, 38],
  ["BSIT", 3, 1, 38],
  ["BSIT", 4, 1, 35],
  ["DICT", 1, 1, 40],
  ["DICT", 2, 1, 36],
  ["DICT", 3, 1, 32],
  ["BSBA-FM", 1, 1, 48],
  ["BSBA-FM", 1, 2, 46],
  ["BSBA-FM", 2, 1, 44],
  ["BSBA-FM", 3, 1, 40],
  ["BSENTREP", 1, 1, 42],
  ["BSENTREP", 2, 1, 40],
  ["BSENTREP", 3, 1, 36],
  ["BSHM", 1, 1, 35],
  ["BSHM", 1, 2, 35],
  ["BSHM", 2, 1, 34],
  ["BSHM", 3, 1, 32],
  ["BSPSY", 1, 1, 45],
  ["BSPSY", 2, 1, 42],
  ["BSPSY", 3, 1, 40],
  ["BSEd-ENG", 1, 1, 42],
  ["BSEd-ENG", 2, 1, 39],
  ["BSEd-ENG", 3, 1, 37],
];

const SLOTS: [string, string][] = [
  ["07:30", "10:30"],
  ["10:30", "13:30"],
  ["13:30", "16:30"],
  ["16:30", "19:30"],
];

function buildTimetable(
  rand: () => number,
  rooms: Room[],
  termId: string,
): { sections: Section[]; classes: ClassSchedule[] } {
  const sections: Section[] = SECTION_DEFS.map(([program, year, block, size]) => ({
    id: `sec_${program.toLowerCase().replace(/[^a-z]/g, "")}_${year}${block}`,
    program,
    year,
    block,
    label: `${program} ${year}-${block}`,
    size,
  }));

  const usable = rooms.filter((r) => r.status === "available");
  const used = new Set<string>(); // `${kind}:${id}:${day}:${slot}`
  const load = new Map<string, number>();
  const classes: ClassSchedule[] = [];
  const days = [1, 2, 3, 4, 5, 6];

  for (const sec of sections) {
    const program = SUBJECTS.filter((s) => s.programs.includes(sec.program) && s.years.includes(sec.year));
    const gened = SUBJECTS.filter((s) => s.programs.includes("*") && s.years.includes(sec.year));
    const picks = [...program, ...gened].slice(0, 6);

    for (const subj of picks) {
      // Part-time faculty carry a lighter load (max 6 classes).
      const deptFaculty = FACULTY.filter(
        ([id, , d, type]) => d === subj.dept && (type === "regular" || (load.get(id) ?? 0) < 6),
      ).map(([id]) => id);
      const candidates = shuffle(
        days.flatMap((d) => SLOTS.map((_, si) => [d, si] as const)).filter(
          // Saturdays are lighter; evenings less common.
          ([d, si]) => (d === 6 ? rand() < 0.35 : true) && (si === 3 ? rand() < 0.6 : true),
        ),
        rand,
      );
      let placed = false;
      for (const [day, si] of candidates) {
        if (used.has(`sec:${sec.id}:${day}:${si}`)) continue;
        const fac = [...deptFaculty]
          .sort((a, b) => (load.get(a) ?? 0) - (load.get(b) ?? 0))
          .find((f) => !used.has(`fac:${f}:${day}:${si}`));
        if (!fac) continue;
        const roomPool = usable.filter((r) =>
          subj.kind === "lab"
            ? subj.dept === "HM"
              ? r.type === "specialized_lab"
              : r.type === "computer_lab"
            : r.type === "lecture" && r.capacity >= sec.size,
        );
        const room = shuffle(roomPool, rand).find((r) => !used.has(`room:${r.id}:${day}:${si}`));
        if (!room) continue;
        used.add(`sec:${sec.id}:${day}:${si}`);
        used.add(`fac:${fac}:${day}:${si}`);
        used.add(`room:${room.id}:${day}:${si}`);
        load.set(fac, (load.get(fac) ?? 0) + 1);
        classes.push({
          id: `cls_${classes.length + 1}`,
          termId,
          subjectId: subj.id,
          sectionId: sec.id,
          facultyId: fac,
          roomId: room.id,
          day,
          start: SLOTS[si][0],
          end: SLOTS[si][1],
        });
        placed = true;
        break;
      }
      if (!placed) console.warn(`[seed] could not place ${subj.code} for ${sec.label}`);
    }
  }
  return { sections, classes };
}

function buildTerm(today: string): Term {
  const [y, m] = today.split("-").map(Number);
  const firstSem = m >= 8;
  const ay = firstSem ? `${y}–${y + 1}` : `${y - 1}–${y}`;
  return {
    id: "term_current",
    name: `AY ${ay} · ${firstSem ? "1st" : "2nd"} Semester`,
    startDate: addDaysKey(today, -98),
    endDate: addDaysKey(today, 63),
    active: true,
  };
}

/** Next date on or after `from` that is a class day (Mon–Sat). */
function nextClassDay(from: string): string {
  return weekdayOf(from) === 0 ? addDaysKey(from, 1) : from;
}

/**
 * Pick the demo "now". If the real time is outside class hours (or a Sunday),
 * start the simulated clock at 10:00 AM on the next class day so the demo shows activity.
 */
function demoNow(real: Date): Date {
  const minutes = real.getHours() * 60 + real.getMinutes();
  const inHours = real.getDay() !== 0 && minutes >= toMinutes("07:30") && minutes < toMinutes("19:30");
  if (inHours) return real;
  let day = dateKey(real);
  if (minutes >= toMinutes("19:30")) day = addDaysKey(day, 1);
  day = nextClassDay(day);
  const d = new Date(`${day}T10:00:00`);
  return d;
}

export function buildSeed(real: Date): Db {
  const rand = mulberry32(20261213);
  const now = demoNow(real);
  const simulated = now.getTime() !== real.getTime();
  const today = dateKey(now);
  const nowIso = now.toISOString();

  const users = buildUsers();
  const { buildings, rooms } = buildRooms();
  const term = buildTerm(today);
  const { sections, classes } = buildTimetable(rand, rooms, term.id);
  const subjects: Subject[] = SUBJECTS.map(({ id, code, title, units, kind }) => ({ id, code, title, units, kind }));

  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...(simulated ? { simulatedNow: nowIso, simulatedSetAt: real.getTime() } : {}),
  };

  const blocks: CalendarBlock[] = [];
  const year = Number(today.slice(0, 4));
  const holidays: [string, string][] = [
    [`${year}-12-25`, "Christmas Day"],
    [`${year}-12-30`, "Rizal Day"],
    [`${year}-12-31`, "Last Day of the Year"],
    [`${year + 1}-01-01`, "New Year's Day"],
  ];
  holidays.forEach(([date, title], i) =>
    blocks.push({ id: `blk_hol_${i}`, scope: "campus", startDate: date, endDate: date, type: "holiday", title }),
  );

  const db: Db = {
    users,
    buildings,
    rooms,
    terms: [term],
    sections,
    subjects,
    classes,
    classExceptions: [],
    reservations: [],
    blocks,
    notifications: [],
    audit: [],
    settings,
  };

  // Class days from today onward.
  const days: string[] = [];
  for (let d = today; days.length < 6; d = addDaysKey(d, 1)) if (weekdayOf(d) !== 0) days.push(d);

  db.blocks.push({
    id: "blk_evt_assembly",
    scope: "room",
    roomId: "rm_mph",
    startDate: days[2],
    endDate: days[2],
    startTime: "13:00",
    endTime: "17:00",
    type: "event",
    title: "Student Council General Assembly",
  });

  // A released class today (later in the day) so "Released" shows on the board.
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const releasable = classes
    .filter((c) => c.day === weekdayOf(today) && toMinutes(c.start) <= nowMin && toMinutes(c.end) > nowMin)
    .concat(classes.filter((c) => c.day === weekdayOf(today) && toMinutes(c.start) > nowMin));
  if (releasable[0]) {
    const ex: ClassException = {
      id: "exc_seed_1",
      classScheduleId: releasable[0].id,
      date: today,
      type: "cancelled",
      reason: "Faculty attending a CHED seminar",
      createdBy: releasable[0].facultyId,
      createdAt: nowIso,
    };
    db.classExceptions.push(ex);
  }

  const wishes: [number, string, string, ReservationPurpose, string, number, string, Reservation["status"]][] = [
    [0, "13:00", "14:30", "consultation", "Thesis consultation — Group 3", 8, "fac_delacruz", "approved"],
    [0, "08:00", "10:00", "makeup", "Make-up class: Networking 1", 38, "fac_reyes", "approved"],
    [0, "15:00", "17:00", "meeting", "IT Department faculty meeting", 12, "fac_flores", "approved"],
    [1, "09:00", "11:00", "exam", "Special exam — Data Structures", 30, "fac_delacruz", "pending"],
    [1, "13:00", "16:00", "event", "Young Entrepreneurs Society orientation", 60, "fac_navarro", "pending"],
    [1, "10:00", "12:00", "makeup", "Make-up class: Lodging Operations", 34, "fac_santos", "approved"],
    [2, "08:00", "09:30", "consultation", "Practicum consultation", 10, "fac_garcia", "pending"],
    [2, "17:00", "19:00", "makeup", "Make-up class: Web Systems", 35, "fac_reyes", "pending"],
    [3, "14:00", "16:00", "meeting", "Accreditation document review", 8, "fac_mercado", "approved"],
    [3, "09:00", "12:00", "event", "Teaching demo practice", 40, "fac_tolentino", "rejected"],
    [4, "13:00", "15:00", "makeup", "Make-up class: Accounting Principles", 44, "fac_lim", "pending"],
    [4, "10:00", "11:00", "consultation", "Capstone adviser meeting", 6, "fac_delacruz", "cancelled"],
  ];

  const roomOrder = shuffle(rooms.filter((r) => r.status === "available"), rand);
  const ownBusy = (fac: string, date: string, start: string, end: string) =>
    classes.some(
      (c) => c.facultyId === fac && c.day === weekdayOf(date) && overlaps(c.start, c.end, start, end),
    ) ||
    db.reservations.some(
      (r) =>
        r.requesterId === fac &&
        r.date === date &&
        ["approved", "pending"].includes(r.status) &&
        overlaps(r.start, r.end, start, end),
    );

  wishes.forEach(([dayIdx, start, end, purpose, title, attendees, requesterId, status], i) => {
    const date = days[dayIdx];
    if (ownBusy(requesterId, date, start, end)) return;
    const occ = occupanciesOn(db, date, { includePending: true });
    const room = roomOrder.find(
      (r) =>
        r.capacity >= attendees &&
        (purpose === "event" ? r.type === "hall" || r.type === "court" || r.capacity >= attendees : r.type !== "hall" && r.type !== "court") &&
        !conflictsInRoom(occ, r.id, start, end).length &&
        !occ.some((o) => o.kind === "pending" && o.roomId === r.id && overlaps(o.start, o.end, start, end)),
    );
    if (!room) return;
    const created = new Date(now.getTime() - (i + 2) * 3600_000).toISOString();
    db.reservations.push({
      id: `res_seed_${i + 1}`,
      roomId: room.id,
      requesterId,
      date,
      start,
      end,
      purpose,
      title,
      attendees,
      status,
      createdAt: created,
      ...(status === "approved" || status === "rejected"
        ? {
            decidedBy: "adm_office",
            decidedAt: created,
            decisionNote:
              status === "rejected" ? "The Multi-Purpose Hall is reserved for the accreditation visit preparations that day." : undefined,
          }
        : {}),
    });
  });

  const notifications: Notification[] = [
    {
      id: "ntf_seed_1",
      userId: "fac_delacruz",
      title: "Reservation approved",
      body: "Your reservation “Thesis consultation — Group 3” was approved.",
      link: "/faculty/reservations",
      channel: "in_app",
      read: false,
      createdAt: nowIso,
    },
    {
      id: "ntf_seed_2",
      userId: "adm_office",
      title: "Pending requests",
      body: `${db.reservations.filter((r) => r.status === "pending").length} room requests are waiting for review.`,
      link: "/admin/requests",
      channel: "in_app",
      read: false,
      createdAt: nowIso,
    },
  ];
  db.notifications = notifications;

  const audit: AuditLog[] = [
    { id: "aud_seed_1", actorId: "system", action: "seed", entity: "database", details: "Demo data loaded", at: nowIso },
  ];
  db.audit = audit;

  return db;
}
