# QuickOps

A request triage queue. A coordinator adds operational requests, sees their state, and runs a deterministic assignment that matches each request to an agent with the right skill and enough free capacity. Requests that cannot be assigned stay in the queue with the reason.

![The queue after running the assignment on the seed data](docs/queue.png)

<details>
<summary>Narrow screen</summary>

<img src="docs/queue-mobile.png" alt="The queue on a phone, with each request shown as a card" width="320">

</details>

## Run it

Requires Node.js 22.12 or later.

```sh
npm install
npm start        # builds the UI, then serves everything at http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm test` | Runs the automated tests |
| `npm run dev` | Development mode with live reload, at http://localhost:5173 |
| `npm run typecheck` | Checks types |
| `npm run reset` | Deletes the database so the next start loads `seed.json` again (stop the server first) |

Set `PORT` to change the port and `DATABASE_PATH` to change where data is stored (default `data/quickops.db`).

## Expected result for the seed data

| Order | Request | Needs | Outcome | Why |
| --- | --- | --- | --- | --- |
| 1 | R101 | api, 3 | Dev (A2) | Dev is left with 2, Anika would be left with 1 |
| 2 | R103 | data, 2 | Mira (A3) | Mira is left with 1, Dev would be left with 0 |
| 3 | R105 | security, 1 | `no_matching_skill` | No agent has the skill |
| 4 | R102 | ui, 2 | Anika (A1) | Mira has only 1 left |
| 5 | R106 | api, 3 | `no_capacity` | Anika and Dev have 2 each |
| 6 | R107 | ui, 2 | Anika (A1) | Mira has only 1 left |
| 7 | R108 | data, 3 | `no_capacity` | Dev has 2, Mira has 1 |
| 8 | R104 | api, 1 | Dev (A2) | Anika is full |
| 9 | R109 | data, 1 | Dev (A2) | Tie with Mira at 1 each, so the lowest ID wins |

Six assigned, three unassigned. Running it again assigns zero and changes nothing.

## API

| Route | Success | Purpose |
| --- | --- | --- |
| `GET /api/agents` | 200 | Agents with skills, capacity, assigned and remaining points, and assigned request IDs |
| `GET /api/requests` | 200 | All requests in processing order, with `assignedAgentId` and `unassignedReason` |
| `POST /api/requests` | 201 | Creates a request. The server generates `id` and `createdAt` |
| `POST /api/assignments/run` | 200 | Runs the assignment and returns a summary |

```sh
curl -X POST localhost:3000/api/requests -H 'Content-Type: application/json' \
  -d '{"title":"Rotate API keys","priority":1,"skill":"api","effortPoints":1}'

curl -X POST localhost:3000/api/assignments/run
# {"assignedCount":6,"assigned":[{"requestId":"R101","agentId":"A2"},...],
#  "unassignedIds":["R105","R106","R108"],
#  "unassigned":[{"requestId":"R105","reason":"no_matching_skill"},...]}
```

Every error has the same shape. `fields` appears only for validation errors and lists every invalid field.

```json
{ "error": { "code": "validation_failed", "message": "Some fields need attention.", "fields": { "title": "Title must be at least 3 characters." } } }
```

| Status | Codes |
| --- | --- |
| 400 | `validation_failed`, `malformed_json`, `bad_request` |
| 404 | `not_found` |
| 413 | `body_too_large` |
| 415 | `unsupported_media_type` |
| 500 | `internal_error` |

## Design Notes

**Stack.** TypeScript throughout: Express, SQLite, React and Vite. SQLite gives transactions and constraints in one local file, with no database server to set up.

```
shared/   types, validation and ordering used by both sides
server/   assignment.ts (the rules), store.ts (SQLite), app.ts (HTTP)
client/   the React UI
tests/    assignment rules, and the API against a real database file
```

**Data model.** Three tables: `agents`, `agent_skills` and `requests`. An assignment is a nullable `assigned_agent_id` on the request, because a request has at most one agent. Remaining capacity is calculated from the assignments and never stored, so the two cannot disagree. Database constraints repeat the validation limits and forbid a request from having both an agent and an unassigned reason. The schema, the seed data and a version marker are written in one transaction, so seeding happens exactly once.

**Algorithm.** `planAssignments` is a pure function: agents and requests in, decisions out.

1. Subtract the effort of existing assignments from each agent's capacity.
2. Sort unassigned requests by priority, `createdAt`, then ID.
3. For each one, keep the agents with the skill. If there are none, record `no_matching_skill`.
4. Of those, keep the agents with enough remaining capacity. If there are none, record `no_capacity`.
5. Pick the agent with the most capacity left, then the lowest ID, and deduct the effort before moving on.

The run reads, decides and saves inside one write transaction, so two simultaneous runs cannot overbook an agent. It is safe to repeat because assigned requests are never reconsidered, and remaining capacity only ever goes down.

**Assumptions.**

- The rules are greedy by design. A smaller, later request can be assigned after a larger one did not fit, and an urgent new request never displaces existing work.
- Capacity is not released, because the brief has no "completed" state.
- IDs compare numerically, so `A2` comes before `A10` and `R999` before `R1000`.
- A new request has no reason until the first run considers it. The UI shows it as waiting for the next run.
- The title is trimmed before its length is checked. Unknown fields such as `id` are rejected instead of ignored, so a caller is never misled about what was saved.
- `assignedCount` counts only what that run assigned, so a repeat run reports 0.

**With more time.** I would let a coordinator mark a request as done, which releases the agent's capacity. Today the team eventually fills up and every new request becomes `no_capacity`. It would need a status on the request and a change to the capacity calculation, while the assignment rules stay the same.

## Status

Everything in the brief is implemented. There is no live deployment, which the brief lists as optional. The UI was checked in a browser at desktop and phone widths, but has no automated tests.

Time spent: TODO
