# QuickOps

QuickOps helps a small operations team decide who does what. You add requests, press **Run assignment**, and each request goes to an agent who has the right skill and enough free time. If nobody can take a request, QuickOps tells you why.

**Live demo: https://quickops.onrender.com**

The demo runs on a free server, so the first visit can take up to a minute to load. Its data resets from time to time.

![QuickOps after running the assignment](docs/board.png)

**How to read the board**

- Each block is a request. The more effort it needs, the taller it is.
- Each column on the left is an agent. The column is as tall as the work they can take on.
- The blocks on the right could not be assigned, with the reason underneath.

<details>
<summary>See the request form and the phone layout</summary>

<img src="docs/add-request.png" alt="The form for adding a request" width="620">

<img src="docs/phone.png" alt="QuickOps on a phone" width="300">

</details>

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or later. In the project folder, run:

```sh
npm install
npm start
```

Then open **http://localhost:3000**. The app starts with 3 agents and 9 sample requests.

To start again with the sample data, stop the app with `Ctrl+C`, then run `npm run reset` and `npm start`.

<details>
<summary>Other commands and settings</summary>

| Command | What it does |
| --- | --- |
| `npm test` | Runs the automated tests |
| `npm run dev` | Starts development mode with live reload |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code for common mistakes |

| Setting | Default | What it changes |
| --- | --- | --- |
| `PORT` | `3000` | The port the app runs on |
| `DATABASE_PATH` | `data/quickops.db` | Where the data is saved |

</details>

## How requests are assigned

1. **Order the requests.** Highest priority first, then oldest, then lowest ID.
2. **Find agents with the right skill.** If there are none, the reason is `no_matching_skill`.
3. **Keep the agents with enough points free.** If there are none, the reason is `no_capacity`.
4. **Pick the agent with the most points free.** If there is a tie, the lowest agent ID wins.

The same data always gives the same result. A request that already has an agent is never moved, so running the assignment twice is safe.

### Result for the sample data

Six requests are assigned and three are not.

| Request | Needs | Result | Why |
| --- | --- | --- | --- |
| R101 | API, 3 points | Dev (A2) | Dev had 5 points free, Anika had 4 |
| R103 | Data, 2 points | Mira (A3) | Mira had 3 points free, Dev had 2 |
| R105 | Security, 1 point | `no_matching_skill` | Nobody covers security |
| R102 | UI, 2 points | Anika (A1) | Mira had only 1 point free |
| R106 | API, 3 points | `no_capacity` | Anika and Dev had 2 points free each |
| R107 | UI, 2 points | Anika (A1) | Mira had only 1 point free |
| R108 | Data, 3 points | `no_capacity` | Dev had 2 points free, Mira had 1 |
| R104 | API, 1 point | Dev (A2) | Anika was full |
| R109 | Data, 1 point | Dev (A2) | Dev and Mira tied, and A2 comes before A3 |

## API

| Route | What it does |
| --- | --- |
| `GET /api/agents` | Lists agents with their skills, points used and points free |
| `GET /api/requests` | Lists all requests in the order they are processed |
| `POST /api/requests` | Adds a request. The server creates the ID and time |
| `POST /api/assignments/run` | Runs the assignment and returns a summary |

<details>
<summary>Examples and error codes</summary>

```sh
curl -X POST localhost:3000/api/requests -H 'Content-Type: application/json' \
  -d '{"title":"Rotate API keys","priority":1,"skill":"api","effortPoints":1}'

curl -X POST localhost:3000/api/assignments/run
```

Errors look like this. `fields` appears only when some of the values sent were invalid.

```json
{
  "error": {
    "code": "validation_failed",
    "message": "Some fields need attention.",
    "fields": { "title": "Title must be at least 3 characters." }
  }
}
```

| Status | Codes |
| --- | --- |
| 400 | `validation_failed`, `malformed_json`, `bad_request` |
| 404 | `not_found` |
| 405 | Wrong method for a route, such as `DELETE`. This one has no body |
| 413 | `body_too_large` |
| 415 | `unsupported_media_type` |
| 500 | `internal_error` |

</details>

## Design Notes

**Tools.** Next.js, TypeScript, SQLite and Tailwind CSS. SQLite keeps everything in one file, so there is no database server to set up.

| Folder | What is inside |
| --- | --- |
| `app/` | The page, and the API routes in `app/api/` |
| `components/` | The parts of the page |
| `lib/` | Labels, and the calls from the page to the API |
| `server/` | The assignment rules (`assignment.ts`), the database (`store.ts`, `db.ts`) and error handling (`http.ts`) |
| `shared/` | Types, validation and sorting used by both sides |
| `tests/` | Tests for the rules, and for the API routes with a real database file |

**Data model.** There are three tables: agents, their skills, and requests. Each request stores the agent it was given to. An agent's free points are worked out from those requests and never saved separately, so the two can't disagree.

**Assignment.** The rules are one function that takes agents and requests and returns decisions. It never touches the database, which makes it easy to test. Each run reads, decides and saves in a single database transaction, so two runs at once can't give an agent too much work.

**Assumptions**

- A small request can be assigned after a larger, more urgent one didn't fit. This follows from the rules in the brief.
- An urgent new request never takes the place of work that is already assigned.
- Points are never given back, because the brief has no "done" state.
- IDs sort by number, so `A2` comes before `A10`.
- A new request shows as waiting until the next run.
- Unknown fields sent to the API are rejected, so nothing is silently ignored.

**What I would add next.** A way to mark a request as done, which would free up that agent's points. Right now the team eventually fills up and every new request ends as `no_capacity`.

## Status

Everything in the brief is complete, including the optional live deployment. The assignment rules and the API have automated tests. The web page was checked in a real browser on phone, tablet and desktop sizes, but has no automated tests of its own.

The filter and form buttons are adapted from an open source component. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Time spent: 180 Minutes
