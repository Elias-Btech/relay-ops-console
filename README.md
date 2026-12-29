# Relay Ops — Task Routing Console

A human-in-the-loop task-routing demo built with the Next.js App Router, TypeScript, Tailwind CSS, and a local JSON store.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The first state request creates `data.json` at the project root with the demo contributors and tasks. Use **Reset demo data** in the console or `POST /api/reset` to restore the seed.

For validation:

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Architecture

- `lib/types.ts` defines expertise areas, contributors, tasks, statuses, routing modes, and audit events.
- `lib/store.ts` owns the JSON persistence. Each state operation is serialized within the Node.js process, reads the latest file contents, and writes changes through a temporary file and atomic rename.
- `lib/service.ts` contains task transitions, contributor occupancy rules, routing attempts, and the simulated background worker.
- `app/api/` exposes the REST endpoints. The operator console in `app/components/operator-console.tsx` polls `GET /api/state` every 1.5 seconds and refreshes elapsed-time displays every second.

### State machine

`CREATED` tasks can enter `ROUTING`. A successful match reserves an available contributor and enters `ASSIGNED`; acceptance moves the task to `ACTIVE`. An assignment can instead become `DECLINED` or `FAILED`, releasing its contributor for recovery. A routing attempt with no available match becomes `NO_MATCH`. Active work can become `COMPLETED`.

Operators can re-route eligible tasks or manually assign them. A manual assignment can be outside the required expertise, but the exception is warned about in the UI and recorded in the audit history. Contributors already assigned to another task cannot be double-booked.

### Routing simulation and recovery

- **NORMAL** waits a random 5–20 seconds; 20% of attempts intentionally remain in `ROUTING` without completing.
- **INSTANT** waits two seconds and assigns an eligible available contributor when one exists.
- **FORCE_HANG** remains in `ROUTING` until an operator intervenes.
- **FORCE_NO_MATCH** completes after three seconds as `NO_MATCH`, regardless of availability.
- Each attempt has a unique `routingAttemptId`. A completing worker re-reads the latest JSON state and only applies its result if the task is still `ROUTING` with the same attempt ID. Late results are ignored and recorded as `STALE_ROUTING_IGNORED`.
- `routingStartedAt` is persisted, so the console continues to show elapsed routing time after a page refresh or server restart. A restart loses in-memory timers, leaving those tasks visible as stalled for an operator to intervene or re-route.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/state` | Read tasks, contributors, and server time |
| `POST` | `/api/tasks` | Create a task; optionally route immediately |
| `POST` | `/api/tasks/:id/route` | Start or replace a routing attempt |
| `POST` | `/api/tasks/:id/intervene` | Assign a selected contributor, with optional note |
| `POST` | `/api/tasks/:id/contributor-action` | Accept, decline, fail, or complete an assignment |
| `POST` | `/api/reset` | Restore seed tasks and contributors |

Routing requests accept `{ "mode": "NORMAL" | "INSTANT" | "FORCE_HANG" | "FORCE_NO_MATCH" }`. Task creation accepts `title`, `description`, `requiredExpertise`, `priority`, and optional `autoRoute` and `mode`. Contributor actions accept an `action`, plus an optional `reason`; interventions accept `contributorId` and an optional `note`.

## Product and technical decisions

- **Silent hangs are deliberate:** a normal-mode hang is a simulation outcome, not an application error. The persisted routing start time and prominent intervention action make this recoverable.
- **Operator actions win races:** attempt IDs fence off delayed background results; stale completions never replace a manual decision.
- **Restart behavior is visible, not hidden:** task state and routing timestamps persist, while transient timers do not. The elapsed-time warning helps operators detect orphaned attempts.
- **Local demo, not a production queue:** this uses a single-process JSON file and in-memory timers, not a database, distributed lock, durable job queue, authentication system, or multi-instance coordination. Run it on a persistent local Node.js server for durable demo data; serverless or ephemeral filesystems do not provide durable storage.
- **Intentional scope limits:** contributor capacity is one assigned/active task each; manual assignment outside expertise is supported with an audit warning, while assigning an already-busy contributor is rejected. No external notifications, real identity system, or work execution integration is included.
