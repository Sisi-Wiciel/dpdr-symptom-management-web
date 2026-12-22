# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- Install dependencies: `npm install`
- Start dev server: `npm run dev`
- Build production bundle: `npm run build`
- Start production server locally: `npm run start`
- Lint: `npm run lint`
- Type-check: `npm run typecheck`
- Generate Prisma client: `npm run db:generate`
- Push schema to local database without creating a migration: `npm run db:push`
- Create/apply a development migration: `npm run db:migrate`
- Seed demo data: `npm run db:seed`

## Local database and bootstrap

- Local Postgres is provided by `docker-compose.yml` on port `5433`.
- Typical local setup:
  1. Copy `.env.example` to `.env`
  2. Start the database: `docker compose up -d db`
  3. Apply schema: `npm run db:push`
  4. Seed demo data: `npm run db:seed`
  5. Start the app: `npm run dev`
- The compose file also includes a `bootstrap` profile that runs `npm run db:push && npm run db:seed` inside the container image.

## Deployment and production operations

- Production stack uses `docker-compose.prod.yml` and `infra/deploy/release.sh`.
- Common release commands:
  - `./infra/deploy/release.sh deploy`
  - `./infra/deploy/release.sh ps`
  - `./infra/deploy/release.sh logs`
  - `./infra/deploy/release.sh down`
- Pushes to `main` trigger `.github/workflows/deploy.yml`, which SSHes to the server, runs `git pull origin main`, then `bash infra/deploy/release.sh deploy`.
- The release script deliberately builds only the `web` image first, then runs bootstrap commands from that image before starting the long-running container. Preserve that sequencing unless you intentionally revisit the prior `esbuild ETXTBSY` production issue described in `README.md`.

## Testing status

- There is currently no first-party automated test suite configured in `package.json`.
- There is no project-specific single-test command at the moment.
- For most changes, the baseline validation is `npm run lint` and `npm run typecheck`.
- For UI, auth, or workspace changes, also run the app and verify the affected flow manually.
- For Prisma/schema/seed changes, run the relevant DB commands (`db:generate`, `db:push`, `db:seed`) as part of validation.

## Architecture overview

This is a Next.js 16 App Router application for DPDR symptom management and research workflows. The app is currently organized around three authenticated roles: patient, clinician, and research assistant.

### Route structure

- `src/app/page.tsx` is the public landing page.
- `src/app/(auth)/signin/page.tsx` handles email/password sign-in and exposes seeded demo accounts.
- `src/app/(workspace)/patient/page.tsx`, `doctor/page.tsx`, and `research/page.tsx` are the three role-specific workspaces.
- There is no separate REST API layer under `src/app/api`; the app primarily uses server components plus Next.js server actions.

### Authentication and authorization

- `middleware.ts` is the first gate. It protects workspace routes, redirects unauthenticated users to `/signin`, and redirects authenticated users to the correct role workspace if they hit the wrong path.
- `src/lib/auth/session.ts` owns JWT session signing/verification, cookie constants, protected-route detection, and role-to-route mapping.
- `src/lib/auth/server.ts` exposes server-side helpers such as `getViewerSession`, `requireViewerSession`, and password authentication.
- `src/lib/auth/actions.ts` contains the sign-in/sign-out server actions.
- Authorization is enforced twice: route-level middleware for navigation, then membership/role checks inside server actions before any mutation.

### Data flow

The app does not fetch raw Prisma data directly in many UI components. Instead, each workspace page consumes a prepared read model from `src/lib/dashboard-data.ts`.

- `getPatientWorkspaceData()` assembles the patient dashboard from memberships, the active daily instrument version, recent scale responses, treatment records, and the self-rated scale library.
- `getDoctorWorkspaceData()` assembles clinician review data such as pending treatment confirmations, recent patient daily responses, and clinician-rated scale cards.
- `getResearchWorkspaceData()` currently provides project-level membership and count summaries for research staff.

This read-model layer is the main aggregation point for workspace screens.

### Mutation pattern

The main write paths live in server action files colocated with the workspace that owns them.

- `src/app/(workspace)/patient/actions.ts`
  - `submitDailyResponseAction()` creates a `ScaleResponse`, adds a `ScaleResponseRevision`, and writes an `AuditEvent` in one Prisma transaction.
  - `submitTreatmentRecordAction()` creates a `TreatmentRecord`, adds a `TreatmentRevision`, and writes an `AuditEvent` in one Prisma transaction.
- `src/app/(workspace)/doctor/actions.ts`
  - `reviewTreatmentRecordAction()` updates the treatment record, appends a new revision, and records the review in `AuditEvent`.

The important invariant is that mutable clinical/research records are paired with revision tables and audit events; changes should preserve that pattern.

### Prisma domain model

`prisma/schema.prisma` centers on these entities:

- `User` with a `primaryRole`
- `Project`
- `ProjectMembership` linking users to projects with role-specific permissions
- `Instrument` and `InstrumentVersion`
- `ScaleResponse` and `ScaleResponseRevision`
- `TreatmentRecord` and `TreatmentRevision`
- `AuditEvent`

The schema is designed around project-scoped participation, versioned instruments, versioned patient/clinician edits, and auditability.

### Instruments and scoring

- `src/lib/instrument-catalog.ts` contains built-in instrument definitions, scale library metadata, empty-answer helpers, and scoring logic.
- Active instrument/version rows are also stored in Prisma, so runtime behavior combines code-defined instrument metadata with DB-backed version records.
- `prisma/seed.ts` reads instrument definitions from `instrument-catalog.ts`, creates demo projects and memberships, inserts active instrument versions, seeds daily responses, treatment revisions, and audit events.

### UI composition

- Shared workspace chrome lives in `src/components/workspace-shell.tsx` and navigation metadata in `src/lib/workspace-nav.ts`.
- Patient and doctor pages are mostly thin server-rendered pages over the read-model layer plus form components.
- Reusable display components such as cards, sparklines, headings, and instrument previews live under `src/components`.

## Demo accounts

The seed script and sign-in page currently use these demo accounts by default:

- Patient: `patient.demo@cds.local`
- Clinician: `clinician.demo@cds.local`
- Research assistant: `research.demo@cds.local`
- Default password: `demo12345` unless overridden by `SEED_DEMO_PASSWORD`

## Important repo-specific notes

- This repository uses npm, not pnpm.
- `postinstall` runs `prisma generate`, so dependency installs expect Prisma client generation to succeed.
- If you change auth/session behavior, verify both middleware redirects and server-side `requireViewerSession` checks.
- If you change workspace mutations, keep the transaction + revision + audit-event pattern aligned.
- If you change deployment files, check both `docker-compose.prod.yml` and `infra/deploy/release.sh` together because the release script depends on the compose service names and bootstrap flow.
