/**
 * Dev seed: one closed past semester (archive demo) and the current semester with
 * deliberate clashes so the conflict engine has something to show on day one.
 * Run with `npm run db:seed` (wipes all data first; refuses to run in production).
 */
import { PrismaClient, type EventStatus, type EventType, type ExpenseCategory } from '@prisma/client';
import {
  canonicalPair,
  detectConflicts,
  type BlockLike,
  type EventLike,
} from '../src/services/conflicts';

const db = new PrismaClient();
const at = (iso: string) => new Date(`${iso}+05:30`); // IST
const DAY = 86_400_000;

type SeedEvent = {
  title: string;
  type: EventType;
  start: string;
  end: string;
  venue: string;
  club: string;
  status: EventStatus;
  audience: string[];
  expected: number;
  budget?: number;
  attendance?: number;
};

type SeedExpense = {
  category: ExpenseCategory;
  amount: number;
  vendor: string;
  description: string;
};

async function reset() {
  await db.notification.deleteMany();
  await db.auditLog.deleteMany();
  await db.conflictComment.deleteMany();
  await db.conflictFlag.deleteMany();
  await db.retrospective.deleteMany();
  await db.expense.deleteMany();
  await db.slotHold.deleteMany();
  await db.event.deleteMany();
  await db.academicBlock.deleteMany();
  await db.categoryAllocation.deleteMany();
  await db.budget.deleteMany();
  await db.calendarFeedToken.deleteMany();
  await db.semester.deleteMany();
  await db.user.deleteMany();
  await db.club.deleteMany();
  await db.venue.deleteMany();
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed production');
  await reset();

  // ── Semesters ────────────────────────────────────────────────────
  const past = await db.semester.create({
    data: {
      label: 'Even 2026',
      start: at('2026-01-05T00:00'),
      end: at('2026-05-15T00:00'),
      isClosed: true,
      closedAt: at('2026-05-20T10:00'),
    },
  });
  const current = await db.semester.create({
    data: { label: 'Odd 2026', start: at('2026-07-20T00:00'), end: at('2026-12-18T00:00') },
  });

  // ── Clubs, venues, users ─────────────────────────────────────────
  const clubNames = [
    'ACM Core Team',
    'Coding Club',
    'ML Club',
    'Cultural Society',
    'Photography Club',
    'Robotics Club',
    'Design Club',
  ];
  const clubId: Record<string, string> = {};
  for (const name of clubNames) {
    clubId[name] = (await db.club.create({ data: { name, isCore: name === 'ACM Core Team' } })).id;
  }

  const venueSpecs: [string, number][] = [
    ['Seminar Hall', 150],
    ['Main Auditorium', 500],
    ['Computer Lab 1', 60],
    ['Open Air Theatre', 300],
    ['Room C-101', 80],
  ];
  const venueId: Record<string, string> = {};
  for (const [name, capacity] of venueSpecs) {
    venueId[name] = (await db.venue.create({ data: { name, capacity } })).id;
  }

  const core = await db.user.create({
    data: {
      email: (process.env.SEED_CORE_EMAIL ?? 'core@example.edu').trim().toLowerCase(),
      name: 'ACM Core Admin',
      role: 'CORE',
      clubId: clubId['ACM Core Team'],
    },
  });
  const execId: Record<string, string> = {};
  for (const name of clubNames.slice(1)) {
    const slug = name.toLowerCase().replace(/[^a-z]+/g, '-');
    execId[name] = (
      await db.user.create({
        data: { email: `${slug}@example.edu`, name: `${name} Lead`, role: 'EXEC', clubId: clubId[name] },
      })
    ).id;
  }

  // ── Budgets ──────────────────────────────────────────────────────
  const makeBudget = async (semesterId: string, total: number, alloc: Record<ExpenseCategory, number>) =>
    db.budget.create({
      data: {
        semesterId,
        total,
        approvalThreshold: 2000,
        allocations: {
          create: (Object.entries(alloc) as [ExpenseCategory, number][]).map(([category, amount]) => ({
            category,
            amount,
          })),
        },
      },
    });
  await makeBudget(current.id, 50000, {
    VENUE: 10000, FOOD: 12000, PRINTING: 5000, EQUIPMENT: 8000,
    PRIZES: 7000, MARKETING: 4000, TRAVEL: 2000, MISC: 2000,
  });
  await makeBudget(past.id, 50000, {
    VENUE: 10000, FOOD: 14000, PRINTING: 4000, EQUIPMENT: 8000,
    PRIZES: 8000, MARKETING: 3000, TRAVEL: 2000, MISC: 1000,
  });

  // ── Helper to create an event row ────────────────────────────────
  const createEvent = (semesterId: string, s: SeedEvent) =>
    db.event.create({
      data: {
        title: s.title,
        type: s.type,
        start: at(s.start),
        end: at(s.end),
        venueId: venueId[s.venue],
        clubId: clubId[s.club],
        organizerId: execId[s.club],
        semesterId,
        audience: s.audience,
        expectedAudience: s.expected,
        plannedBudget: s.budget,
        actualAttendance: s.attendance,
        status: s.status,
      },
    });

  // ── Past semester: events, expenses, retrospectives ──────────────
  const pastEvents: { e: SeedEvent; expenses: SeedExpense[]; retro?: [string, string, string] }[] = [
    {
      e: { title: 'Intro to Git & GitHub', type: 'WORKSHOP', start: '2026-02-10T17:00', end: '2026-02-10T19:00', venue: 'Computer Lab 1', club: 'Coding Club', status: 'VERIFIED', audience: ['Y1'], expected: 55, budget: 3000, attendance: 48 },
      expenses: [
        { category: 'PRINTING', amount: 600, vendor: 'CopyHub', description: 'Handouts' },
        { category: 'FOOD', amount: 1800, vendor: 'Campus Canteen', description: 'Snacks and tea' },
      ],
    },
    {
      e: { title: 'HackFest 24', type: 'TECHNICAL', start: '2026-03-07T10:00', end: '2026-03-07T18:00', venue: 'Main Auditorium', club: 'Coding Club', status: 'VERIFIED', audience: ['ALL'], expected: 200, budget: 18000, attendance: 176 },
      expenses: [
        { category: 'VENUE', amount: 4000, vendor: 'Event Services', description: 'Stage and sound' },
        { category: 'FOOD', amount: 7800, vendor: 'Spice Route Caterers', description: 'Meals for participants' },
        { category: 'PRIZES', amount: 6000, vendor: 'Trophy Hub', description: 'Winner prizes' },
        { category: 'MARKETING', amount: 1400, vendor: 'PrintWorks', description: 'Posters and banners' },
      ],
      retro: [
        'Registration desk ran smoothly and sponsors were happy with the turnout.',
        'Lunch arrived 40 minutes late and the Wi-Fi dropped during demos.',
        'Confirm catering 3 days ahead and borrow a spare router from the lab.',
      ],
    },
    {
      e: { title: 'Spring Cultural Evening', type: 'CULTURAL', start: '2026-03-21T18:00', end: '2026-03-21T21:00', venue: 'Open Air Theatre', club: 'Cultural Society', status: 'VERIFIED', audience: ['ALL'], expected: 300, budget: 14000, attendance: 260 },
      expenses: [
        { category: 'VENUE', amount: 5000, vendor: 'Event Services', description: 'Lighting and sound' },
        { category: 'FOOD', amount: 4500, vendor: 'Campus Canteen', description: 'Refreshments for performers' },
        { category: 'EQUIPMENT', amount: 3200, vendor: 'StagePro Rentals', description: 'Stage props' },
        { category: 'MARKETING', amount: 1800, vendor: 'PrintWorks', description: 'Posters' },
      ],
      retro: [
        'Strong attendance and great performances.',
        'Clashed with a technical event for first years, so some performers dropped out.',
        'Check the technical calendar before fixing evening dates.',
      ],
    },
    {
      e: { title: 'Intro to ML', type: 'WORKSHOP', start: '2026-02-24T17:00', end: '2026-02-24T19:00', venue: 'Seminar Hall', club: 'ML Club', status: 'VERIFIED', audience: ['Y2', 'Y3'], expected: 100, budget: 4000, attendance: 82 },
      expenses: [
        { category: 'FOOD', amount: 2200, vendor: 'Campus Canteen', description: 'Refreshments' },
        { category: 'PRINTING', amount: 700, vendor: 'CopyHub', description: 'Workbooks' },
        { category: 'MISC', amount: 500, vendor: 'Stationery World', description: 'Certificates' },
      ],
      retro: [
        'Hands-on notebooks kept people engaged.',
        'Laptops ran out of battery, with too few power strips.',
        'Ask attendees to charge laptops and bring extension boards.',
      ],
    },
    {
      e: { title: 'Robo Race', type: 'TECHNICAL', start: '2026-04-04T10:00', end: '2026-04-04T15:00', venue: 'Open Air Theatre', club: 'Robotics Club', status: 'VERIFIED', audience: ['ALL'], expected: 120, budget: 9000, attendance: 110 },
      expenses: [
        { category: 'EQUIPMENT', amount: 5400, vendor: 'RoboMart', description: 'Track materials and sensors' },
        { category: 'PRIZES', amount: 3000, vendor: 'Trophy Hub', description: 'Prizes' },
        { category: 'FOOD', amount: 1500, vendor: 'Campus Canteen', description: 'Volunteer meals' },
      ],
    },
    {
      e: { title: 'Photo Walk: Old City', type: 'SOCIAL', start: '2026-04-12T07:00', end: '2026-04-12T10:00', venue: 'Room C-101', club: 'Photography Club', status: 'VERIFIED', audience: ['Y1', 'Y2'], expected: 40, budget: 1500, attendance: 31 },
      expenses: [
        { category: 'TRAVEL', amount: 900, vendor: 'City Cabs', description: 'Transport' },
        { category: 'FOOD', amount: 500, vendor: 'Campus Canteen', description: 'Breakfast' },
        { category: 'PRINTING', amount: 300, vendor: 'PrintWorks', description: 'Photo prints' },
      ],
    },
  ];

  for (const { e, expenses, retro } of pastEvents) {
    const ev = await createEvent(past.id, e);
    for (const x of expenses) {
      await db.expense.create({
        data: {
          ...x,
          spentOn: new Date(ev.start.getTime() - 2 * DAY),
          status: 'APPROVED',
          eventId: ev.id,
          semesterId: past.id,
          clubId: ev.clubId,
          createdById: execId[e.club],
          reviewedById: x.amount > 2000 ? core.id : null,
          reviewedAt: x.amount > 2000 ? new Date(ev.start.getTime() - DAY) : null,
        },
      });
    }
    if (retro) {
      await db.retrospective.create({
        data: { eventId: ev.id, wentWell: retro[0], wentWrong: retro[1], tips: retro[2] },
      });
    }
  }

  // ── Current semester: blackout blocks ────────────────────────────
  await db.academicBlock.createMany({
    data: [
      { title: 'Mid-sem exams', kind: 'EXAM', start: at('2026-10-19T09:00'), end: at('2026-10-23T17:00'), audience: ['ALL'], semesterId: current.id },
      { title: 'Festival break', kind: 'HOLIDAY', start: at('2026-11-07T00:00'), end: at('2026-11-10T23:59'), audience: ['ALL'], semesterId: current.id },
    ],
  });

  // ── Current semester: events (with deliberate clashes) ───────────
  const currentEvents: SeedEvent[] = [
    { title: 'CodeSprint Contest', type: 'TECHNICAL', start: '2026-10-14T17:00', end: '2026-10-14T19:00', venue: 'Seminar Hall', club: 'Coding Club', status: 'VERIFIED', audience: ['Y2', 'Y3'], expected: 80, budget: 6000 },
    { title: 'AI/ML Bootcamp', type: 'TECHNICAL', start: '2026-10-14T17:00', end: '2026-10-14T19:00', venue: 'Computer Lab 1', club: 'ML Club', status: 'PENDING', audience: ['Y2'], expected: 50, budget: 3500 },
    { title: 'Design Workshop', type: 'WORKSHOP', start: '2026-10-14T18:00', end: '2026-10-14T20:00', venue: 'Seminar Hall', club: 'Design Club', status: 'PENDING', audience: ['Y4'], expected: 40, budget: 2500 },
    { title: 'Cultural Night Rehearsal', type: 'CULTURAL', start: '2026-10-15T16:00', end: '2026-10-15T18:00', venue: 'Main Auditorium', club: 'Cultural Society', status: 'VERIFIED', audience: ['Y1', 'Y2'], expected: 120, budget: 3000 },
    { title: 'Photography Walk', type: 'SOCIAL', start: '2026-10-15T17:00', end: '2026-10-15T19:00', venue: 'Open Air Theatre', club: 'Photography Club', status: 'PENDING', audience: ['Y1'], expected: 30, budget: 1000 },
    { title: 'Robotics Demo Day', type: 'TECHNICAL', start: '2026-10-17T10:00', end: '2026-10-17T13:00', venue: 'Seminar Hall', club: 'Robotics Club', status: 'VERIFIED', audience: ['ALL'], expected: 140, budget: 8000 },
    { title: 'Open Mic Night', type: 'CULTURAL', start: '2026-10-21T18:00', end: '2026-10-21T20:00', venue: 'Main Auditorium', club: 'Cultural Society', status: 'PENDING', audience: ['ALL'], expected: 200, budget: 4000 },
  ];
  const created: Record<string, string> = {};
  for (const s of currentEvents) created[s.title] = (await createEvent(current.id, s)).id;

  // ── Current semester: expenses ───────────────────────────────────
  const currentExpenses: (SeedExpense & { club?: string; event?: string; on: string; status?: 'APPROVED' | 'PENDING' })[] = [
    { category: 'VENUE', amount: 3500, vendor: 'Event Services', description: 'Sound system deposit', club: 'Coding Club', event: 'CodeSprint Contest', on: '2026-10-06' },
    { category: 'FOOD', amount: 2400, vendor: 'Campus Canteen', description: 'Snacks for rehearsal', club: 'Cultural Society', event: 'Cultural Night Rehearsal', on: '2026-10-08' },
    { category: 'EQUIPMENT', amount: 4500, vendor: 'RoboMart', description: 'Robotics kits for demo day', club: 'Robotics Club', event: 'Robotics Demo Day', on: '2026-10-07', status: 'PENDING' },
    { category: 'PRINTING', amount: 1200, vendor: 'PrintWorks', description: 'Orientation posters', on: '2026-08-12' },
    { category: 'MARKETING', amount: 2200, vendor: 'AdBoost Studio', description: 'Social media promotion', on: '2026-09-05' },
    { category: 'PRIZES', amount: 5000, vendor: 'Trophy Hub', description: 'Trophies for September contest', on: '2026-09-20' },
    { category: 'FOOD', amount: 3800, vendor: 'Spice Route Caterers', description: 'Freshers welcome meet', on: '2026-08-25' },
    { category: 'VENUE', amount: 2500, vendor: 'Event Services', description: 'Open Air Theatre setup', on: '2026-09-12' },
    { category: 'TRAVEL', amount: 1100, vendor: 'City Cabs', description: 'Guest speaker transport', on: '2026-09-28' },
    { category: 'MISC', amount: 650, vendor: 'Stationery World', description: 'Stationery', on: '2026-08-18' },
  ];
  for (const x of currentExpenses) {
    const status = x.status ?? 'APPROVED';
    await db.expense.create({
      data: {
        category: x.category,
        amount: x.amount,
        vendor: x.vendor,
        description: x.description,
        spentOn: at(`${x.on}T12:00`),
        status,
        eventId: x.event ? created[x.event] : null,
        semesterId: current.id,
        clubId: clubId[x.club ?? 'ACM Core Team'],
        createdById: x.club ? execId[x.club] : core.id,
        reviewedById: status === 'APPROVED' && x.amount > 2000 ? core.id : null,
        reviewedAt: status === 'APPROVED' && x.amount > 2000 ? at(`${x.on}T18:00`) : null,
      },
    });
  }

  // ── Run the real conflict engine over the current semester ───────
  const events = await db.event.findMany({
    where: { semesterId: current.id, status: { in: ['PENDING', 'VERIFIED'] } },
  });
  const blocks = await db.academicBlock.findMany({ where: { semesterId: current.id } });
  const likes: EventLike[] = events.map((e) => ({
    id: e.id,
    title: e.title,
    type: e.type,
    start: e.start,
    end: e.end,
    venueId: e.venueId,
    audience: e.audience,
    expectedAudience: e.expectedAudience,
  }));
  const blockLikes: BlockLike[] = blocks.map((b) => ({
    id: b.id,
    title: b.title,
    start: b.start,
    end: b.end,
    audience: b.audience,
  }));

  const seen = new Set<string>();
  for (const e of likes) {
    for (const c of detectConflicts(e, likes, blockLikes)) {
      if (c.withKind === 'EVENT') {
        const [a, b] = canonicalPair(e.id, c.withId);
        if (seen.has(`${a}:${b}`)) continue;
        seen.add(`${a}:${b}`);
        await db.conflictFlag.create({
          data: { eventAId: a, eventBId: b, severity: c.severity, reasons: c.reasons },
        });
      } else {
        await db.conflictFlag.create({
          data: { eventAId: e.id, blockId: c.withId, severity: c.severity, reasons: c.reasons },
        });
      }
    }
  }

  const flags = await db.conflictFlag.findMany();
  for (const f of flags.filter((x) => x.severity !== 'LOW')) {
    await db.notification.create({
      data: {
        userId: core.id,
        kind: 'CONFLICT_FLAGGED',
        title: `${f.severity === 'HIGH' ? 'High' : 'Medium'} conflict flagged`,
        body: f.reasons[0],
        href: '/review',
      },
    });
  }

  const bySeverity = (s: string) => flags.filter((f) => f.severity === s).length;
  console.log(
    `Seeded: 2 semesters, ${clubNames.length} clubs, ${venueSpecs.length} venues, ` +
      `${pastEvents.length + currentEvents.length} events, ` +
      `${flags.length} conflict flags (HIGH ${bySeverity('HIGH')}, MEDIUM ${bySeverity('MEDIUM')}, LOW ${bySeverity('LOW')}).`,
  );
  console.log(`CORE admin email: ${core.email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
