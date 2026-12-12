# PUP-Sched

Room scheduling and reservation system for **PUP San Juan Campus** (prototype).

PUP-Sched shows which rooms are vacant right now, lets faculty reserve free rooms for make-up classes, consultations, exams and meetings, and gives the scheduling office one place to manage regular class schedules and approve requests.

> **Prototype:** there is no backend or database. All data is mock data stored in the browser's `localStorage`. Email and SMS notifications are simulated.

## Features

**Students (no login needed)**
- Vacant-now view with live room status
- Room finder by date, time, size and equipment
- Weekly timetables by section, faculty or room (with "my section" shortcut)
- Room Board: full-screen live display for a lobby TV

**Faculty**
- My day: today's classes, upcoming reservations, free rooms
- Reserve a room: only free slots are offered; clashes are explained
- Release a class ("not holding class today") so the room shows as vacant for that date
- Check in to a reservation, cancel, and get notifications

**Scheduling office (admin)**
- Overview dashboard with utilization and peak hours
- Approval queue (ordered by purpose, then request time) and override
- Regular schedules with clash detection and CSV import/export
- Rooms, sections, subjects, users, holidays and maintenance blocks
- Reports (utilization, faculty load), audit log, system page (backup/restore, reset data, rules)

### Scheduling rules

1. Holidays, suspensions and maintenance blocks override everything.
2. Regular class schedules have priority and can never be booked over, unless the faculty member releases that class for a specific date.
3. Reservations are allowed only in free slots. Competing requests are ordered by purpose (exam → make-up class → consultation → meeting → event), then by who asked first.

## Tech stack

Next.js (App Router) · TypeScript · Tailwind CSS · shadcn/ui · TanStack Query · Zod · date-fns · Recharts · PapaParse · Vitest

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Scheduling office (admin) | admin@pupsched.demo | demo1234 |
| Faculty (regular) | faculty@pupsched.demo | demo1234 |
| Faculty (part-time) | parttime@pupsched.demo | demo1234 |

The login page also has one-click demo buttons.

### Demo clock

The clock button in the top bar lets you jump to any date and time (e.g. Monday 8:00 AM) so you can demo the live room status outside class hours. When the demo data is first loaded on a Sunday or at night, the clock starts at 10:00 AM on the next class day.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests for the scheduling rules |

## Architecture

The code follows the layered architecture of the system design:

| Layer | Folder | What it does here |
|---|---|---|
| Presentation | `src/app`, `src/components` | Pages for web and mobile (responsive, bottom navigation on phones) |
| Application | `src/services` | User Management, Room Management, Class Schedule, and Reservation & Availability services |
| Integration | `src/integration` | Mock API gateway, event bus, notification outbox, CSV import/export |
| Data | `src/data` | Repositories over `localStorage`, seed data |
| Security | `src/security` | Demo login (hashed passwords), role permissions, route guards, input validation, audit log |
| Infrastructure | `src/infrastructure` | App config and the (simulated) clock |

The scheduling rules themselves (room status, conflict checks, room suggestions, utilization) are pure functions in `src/lib/engine` and are covered by unit tests.

All writes go through `src/integration/gateway.ts` (latency → session check → permission check → service → audit → events), so replacing the mock data layer with a real API later only touches the data and integration layers.

## Resetting data

Admin → System → **Reset demo data**, or clear the site's local storage in your browser.
