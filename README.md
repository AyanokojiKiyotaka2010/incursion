# ClubSync

**Conflict-aware events and transparent expenses for campus clubs.**
Built for Incursion · Track 2.

Clubs submit events; the system flags clashes (same venue, same audience, exams, back-to-back
slots) *before* they happen, and the core team decides. Every rupee of the semester budget is
tracked with receipts, and each semester's history is archived for whoever comes next.

> The system **flags, it never cancels.** All decisions stay with the ACM core team, and every
> decision is written to the audit log.

## Stack

Next.js (App Router, TypeScript) · Tailwind CSS v4 · shadcn/ui · FullCalendar · PostgreSQL (Neon/Supabase) ·
Prisma · NextAuth (Google) · Cloudinary · Zod · Vitest · Gemini free tier (advisory features only)

## Getting started

```bash
npm install
cp .env.example .env          # fill DATABASE_URL, DIRECT_URL, SEED_CORE_EMAIL
npx prisma migrate dev --name init
npm run db:seed               # demo data with deliberate clashes
npx shadcn@latest add button card input label badge dialog dropdown-menu table tabs select textarea sonner popover separator skeleton sheet checkbox
npm run dev                   # http://localhost:3000  ·  /api/health should report db "up"
```

Free Postgres: create a project on [Neon](https://neon.tech), copy the pooled string into
`DATABASE_URL` and the direct string into `DIRECT_URL`.

## Auth setup (Google sign-in)

1. In [Google Cloud Console](https://console.cloud.google.com), create a project, then
   **APIs & Services → OAuth consent screen** (External; add yourself and teammates as test users).
2. **Credentials → Create credentials → OAuth client ID → Web application.** Add the redirect URI
   `http://localhost:3000/api/auth/callback/google` (add your Vercel URL later).
3. Put the client ID and secret in `.env` along with `NEXTAUTH_URL` and `NEXTAUTH_SECRET`
   (see `.env.example`).
4. Set `SEED_CORE_EMAIL` to your own Google email and run `npm run db:seed`, so that account is CORE.
   Everyone else starts as MEMBER; CORE promotes people on the **Users & roles** page.

Check your session at `/api/me`.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` / `lint` / `test` | Quality gates |
| `npm run db:migrate` / `db:deploy` | Create / apply migrations |
| `npm run db:seed` / `db:reset` | Demo data (dev only) / reset DB |
| `npm run db:studio` | Browse data in Prisma Studio |

## Project structure

```
prisma/            schema, migrations, seed
src/app/           routes (pages + API route handlers)
src/components/ui  shadcn components
src/lib/           db client, env validation, utils
src/services/      pure business logic: conflicts, slots (unit-tested)
docs/              architecture notes
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for design decisions.

## Roadmap

- [x] **Phase 0** · Scaffold, schema, seed data, conflict engine and slot finder
- [x] **Phase 1** · Auth and role-based access
- [x] **Phase 2** · Events, calendar, live conflict check, review queue
- [ ] **Phase 3** · Expenses, receipts, approvals, per-event budgets
- [ ] **Phase 4** · Dashboard, forecasts, notifications
- [ ] **Phase 5** · Archive, retrospectives, audit log, handover report
- [ ] **Phase 6** · Gemini assistive features
- [ ] **Phase 7** · Heatmap, soft holds, ICS feeds, anomaly detection, ledger verification
