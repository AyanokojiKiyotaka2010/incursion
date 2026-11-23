# Architecture

## Principles

1. **Deterministic core.** Conflict detection, slot scoring, budget maths and anomaly checks are
   plain, unit-tested functions. They are accurate and explainable.
2. **AI is advisory.** Gemini only parses text, reads receipts and phrases explanations. It never
   detects conflicts and never makes decisions. If the quota runs out, core features still work.
3. **Humans decide.** The system flags and suggests; it never auto-cancels, auto-rejects or
   auto-approves above the threshold. Decisions are recorded with a note (institutional memory).
4. **One deployable.** Next.js serves the UI and the API (route handlers / server actions).

## System overview

```mermaid
flowchart LR
  B[Browser<br/>Next.js UI] --> H[Route handlers / Server actions<br/>auth + RBAC + Zod]
  H --> S1[services/conflicts]
  H --> S2[services/slots]
  H --> S3[services/budget]
  H --> S4[services/notify]
  H --> S5[services/ai]
  S1 & S2 & S3 & S4 --> P[(PostgreSQL<br/>via Prisma)]
  H --> C[Cloudinary<br/>receipts]
  S5 --> G[Gemini API]
  CR[Vercel Cron] --> H
```

## Conflict rules

| Severity | Condition |
|---|---|
| **HIGH** | Same venue and overlapping time; or event falls inside an academic block (exam/holiday) for a shared audience |
| **MEDIUM** | Overlapping time, shared audience, same event type |
| **LOW** | Overlapping time, shared audience, different type; or turnaround/travel buffer breach (default 30 min) |

One pair of events yields one flag whose severity is the highest triggered rule. Audience tags
match on intersection; `ALL` matches everything. Flags are stored with the CORE decision note.

## Roles

| Capability | MEMBER | EXEC | CORE |
|---|:-:|:-:|:-:|
| View verified calendar and archive | ✓ | ✓ | ✓ |
| Submit / edit own club's events | | ✓ | ✓ |
| Log expenses (own club) | | ✓ | ✓ |
| Verify or reject events, decide conflict flags | | | ✓ |
| Approve expenses above threshold | | | ✓ |
| Manage venues, blackout dates, budgets, semester close | | | ✓ |
| View audit log | | | ✓ |

## Planned routes

Pages: `/` · `/login` · `/calendar` · `/events` · `/events/new` · `/events/[id]` · `/review` ·
`/expenses` · `/expenses/new` · `/dashboard` · `/archive` · `/archive/[semesterId]` · `/admin` ·
`/transparency`

API: `/api/health` · `/api/events` · `/api/events/check` (live conflict check) ·
`/api/events/[id]/verify` · `/api/flags/[id]` · `/api/expenses` · `/api/upload-signature` ·
`/api/cron/*` · `/api/ics/[token]` · `/api/ai/*`

## Data model

Defined in `prisma/schema.prisma`: `User`, `Club`, `Venue`, `Semester`, `Event`, `ConflictFlag`,
`ConflictComment`, `AcademicBlock`, `SlotHold`, `Budget`, `CategoryAllocation`, `Expense`,
`Retrospective`, `Notification`, `CalendarFeedToken`, `AuditLog`.

## Security notes

- Every handler checks the session and role through one RBAC helper (Phase 1).
- All input is validated with Zod; money is stored as `Decimal`.
- Receipts use signed uploads and authenticated delivery on Cloudinary.
- Secrets live in environment variables; `.env` is git-ignored, `.env.example` documents them.
- Cron routes require a shared secret.
