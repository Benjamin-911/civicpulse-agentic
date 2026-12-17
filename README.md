# CivicPulse

**One report. Five agents. A civic case that does not disappear.**

CivicPulse is a civic reporting desk for Freetown, Sierra Leone. A resident
writes one plain-language message about a burst pipe, a blocked drain or a
sparking transformer. Five narrow AI agents classify it, check it against open
cases, verify that it is a real report, route it to the desk that owns the
problem, and set a response target — while the resident watches each hand-off
appear live.

Originally built for the [Zyrelyx Global AI Hackathon 2026](https://zyrelyx-global-ai-hackathon.devpost.com/),
and entered in the **Open Agentic Web Challenge 2027** (Cognizant, MIT NANDA,
Mozilla) as an agentic website: the desk publishes a manifest and a network
definition, and visitors can run that network in their own browser. A second
origin, the [Lumley Community Association](https://civicpulse-lumley.vercel.app),
calls this desk as a peer.
Built by Bernard Gamanga, solo, in Freetown.

- **Live desk (agentic entry):** https://civicpulse-agentic.vercel.app
- **Live peer site:** https://civicpulse-lumley.vercel.app
- **Repos:** `Benjamin-911/civicpulse-agentic`, `Benjamin-911/civicpulse-lumley`
- **Original Zyrelyx entry (kept live, unchanged):** https://civicpulse-ten-lilac.vercel.app
- **Walkthrough of the original entry (2:36):** https://youtu.be/2bXHh73_wVU

## Why this exists

In Freetown, a civic complaint usually travels through a phone call, a
Facebook group or a WhatsApp forward. Three things go wrong:

1. **Nothing is a case.** There is no public ID, no owner, no clock and no
   shared view. A report can vanish without anyone deciding that it should.
2. **The same issue is reported five times.** Crews are sent twice to one burst
   pipe and not at all to the next street.
3. **Residents stop reporting.** When nothing comes back, the rational move is
   to give up. The desk loses its best sensor: the people who live there.

CivicPulse is an attempt at the smallest honest fix: make the pipeline visible,
give every report an ID and a clock, and keep a human in the loop.

## What it does

| Agent | Job | Deterministic fallback |
| --- | --- | --- |
| **Intake** | Summarises the text, picks a category, area, urgency, asks for one missing detail, removes phone numbers and emails | Keyword rules, first-sentence summary, regex redaction |
| **Dedupe** | Compares the new report with up to 60 open cases and links the same issue | Weighted token overlap + same category + same area + recency |
| **Verify** | Decides accept / review / reject, with reasons and a spam score | Spam phrases, caps ratio, repeated characters, length |
| **Route** | Chooses a desk and writes a dispatch work order | Specialist desk lookup, general desk when review is needed |
| **Follow-up** | Sets an urgency-adjusted response target and writes the resident a plain-language update | SLA maths and a templated message |

The pipeline is linear and deliberate. Each agent has a typed output and one
deterministic path. If the model is unavailable, slow or returns bad JSON, the
step is recorded as a fallback and the case still reaches an agency. A rejected
report records routing and follow-up as **skipped**, so the trace explains the
stop instead of pretending the work happened.

## Agentic layer

The desk is also a site an agent can call. `/ask` runs a public agent network in
the visitor's browser, on the visitor's own model key, and its tools call this
site's API.

| Public file | What it is |
| --- | --- |
| `/agent-manifest.json` | Brand, network entry, router, actions module, peer policy |
| `/civicpulse.network.json` | The compiled network: two agents and their tools |
| `/links.json` | Which networks this origin exports |
| `/agent-mcp.json` | MCP facade declaration (none: no public host for it) |
| `/.well-known/nsdeploy.json` | Discovery for other agentic sites |
| `/bridge/action-bridge.html` | Hidden frame a partner site uses to call this desk |

- **Two agents, not five.** `desk_assistant` is the front agent; `agency_guide`
  answers questions about the agency directory. The five-agent pipeline stays
  server-side, where it writes the auditable trace. Duplicating it in the
  browser would be theatre, and the trace would no longer be the record.
- **Five actions.** `get_desk_snapshot`, `find_open_cases`, `get_case`,
  `list_agencies`, `file_report`. They call the same routes as the site, so the
  runtime never holds a database handle or a service key.
- **One irreversible action.** `file_report` is marked `irreversible`, so the
  page shows its own confirmation dialog — area, category, the report text and
  what happens next — before anything is sent. Declining sends nothing.
- **The key is the visitor's.** Messages go to the provider the visitor chooses
  and the key stays in their browser. A visitor without a key can still use the
  report form, which runs the server-side path.
- **A peer site calls the desk.** The Lumley Community Association publishes its
  own manifest, network and bridge, and keeps a closed peer policy with one
  entry: this desk. A civic problem passes a consent card (the host name and the
  first 140 characters of the request), then the desk opens its own confirmation
  window on its own origin. The desk shares its reads with any origin; the one
  write, `file_report`, is a bridge action restricted to the caller origins
  listed in `public/bridge/file-report-window.js`.
- **Cases persist.** Production runs on Turso. `/api/health` reports
  `storage: turso` and `persistent: true`, and a case page keeps working after a
  redeploy.

Edit `public/civicpulse.hocon`, then rebuild and re-check:

```bash
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs \
  public/civicpulse.hocon --manifest public/agent-manifest.json
node ../agentic-web/skills/agentify-website/scripts/check_partner.mjs \
  http://127.0.0.1:3110/civicpulse
```

The build enforces a 5,000-character instruction budget per agent, because the
runtime adds context on top; `check_partner.mjs` loads every public file from a
cold start and confirms another origin can call the network.

## Measured behaviour

`npm run measure` files 17 labelled reports through `POST /api/reports` on a
throwaway database, with no category supplied, and scores what came back.
Across three runs of the current build:

- category and routing: 17 of 17 cases on the right desk (routing counted only
  where a dispatch was expected)
- dedupe: 3 repeats linked, no false links
- spam: 2 of 2 rejected, 0 of 15 real reports rejected
- median 11.6 s and p95 18.4 s from submit to a finished case

The set is small, and these runs follow fixes that earlier runs exposed. Both
facts, the per-case table and the raw traces are in
[docs/measurement-summary.md](docs/measurement-summary.md); `npm run summarise`
rebuilds that file from `measurements/*.json`.

## Try it

1. Open https://civicpulse-agentic.vercel.app and press one of the example chips
   (**Burst pipe** is the best first run). Submit it and watch five steps stream in.
2. Submit the same example again. Dedupe links it to the first case; the route
   step is skipped and no second work order is created.
3. Submit the spam example. Verification rejects it; the trace stops honestly.
4. Open **Agency console** and sign in with `civicpulse-demo`. Start work on a
   case, leave a note, or mark it resolved. The public case page updates.
5. Open **Dashboard** to see intake, status mix, desk load and the latest
   timeline entries from the same tables.

## Stack

- **Next.js 16.5.1** App Router, React 19, TypeScript, Tailwind CSS 4
- **Gemini Flash Lite** via a server-only helper (`src/lib/llm.ts`), JSON
  response schema, 9-second call timeout, two retries, Zod validation
- **libSQL** (`@libsql/client`) — SQLite file locally, Turso in production
- **NDJSON over `fetch`** — one streamed line per pipeline event, no WebSocket
  and no polling
- **No auth provider, no webfont, no image downloads** — system fonts only, and
  the map texture is a CSS gradient

## Run locally

Requires Node 20.9+.

```bash
npm install
cp .env.example .env.local   # optional; the app runs with an empty file
npm run dev
```

Open <http://localhost:3000>. The first request seeds 11 demo cases into
`.data/civicpulse.db`. Nothing is sent to a model unless `GEMINI_API_KEY` is
set.

Useful commands:

```bash
npm test        # 24 pure-logic and agent checks, no network
npm run lint    # ESLint
npm run typecheck
npm run build
npm run verify  # test + typecheck + production build
npm run measure # score the five agents against a labelled set (see MEASUREMENTS.md)
npm run seed    # seed the demo desk if it is empty
npx tsx scripts/seed.ts --reset   # replace the demo data
```

## API

| Route | Purpose |
| --- | --- |
| `POST /api/reports` | Run the pipeline and stream events as NDJSON |
| `GET /api/reports` | Public feed; filters `status`, `category`, `agency`, `open`, `limit` |
| `GET /api/reports/:publicId` | One case with steps, events and linked duplicate |
| `POST /api/reports/:publicId/status` | Console only: `routed`, `in_progress`, `resolved` + optional note |
| `POST /api/reports/:publicId/notes` | Console only: append a desk note |
| `POST /api/console/session` | Exchange the access code for an HTTP-only cookie (`DELETE` signs out) |
| `GET /api/analytics` | Counts, median route time, category and status buckets |
| `GET /api/agencies` | Public agency directory, without the placeholder contacts |
| `GET /api/health` | Storage mode, model label, report count, key presence |

Every browser-facing response is mapped through `src/lib/public.ts`, which
removes the internal UUID and the stored contact field. The intake step writes
the redacted text back to the row, so later agents never see the original
contact details either.

## Data model

Three tables, created on first use:

- `reports` — public ID, redacted text, summary, category, area, urgency,
  status, agency, duplicate link, due time, timestamps, contact (server only)
- `report_steps` — append-only agent trace: agent, status, reasoning, JSON
  input/output, confidence, duration, model, attempt
- `report_events` — the resident-facing timeline: created, status change, desk
  note, message sent back to the resident

## Storage modes

| Mode | When | Behaviour |
| --- | --- | --- |
| `file` | Local dev, no Turso URL | SQLite under `.data/`, seeded on first load |
| `turso` | `TURSO_DATABASE_URL` set | Persistent hosted libSQL |
| `memory` | Vercel without Turso, or `CIVICPULSE_MEMORY_DB=1` | In-process store, seeded on first use, **resets on a cold start** |

`/api/health` always reports which mode is active, so the demo never pretends
to be persistent when it is not. The deployed desk runs on a free Turso database,
so filed cases and their case pages survive a redeploy.

## Privacy and safety

- Phone numbers and emails are extracted at intake and excluded from every
  public shape; the public case page only ever renders redacted text.
- Case pages are `noindex` and use a random six-character public ID, not a
  sequential row number.
- The console is a separate surface with an HTTP-only cookie. The shared code is
  a prototype gate, not production auth.
- Agents propose; people decide. A vague or sensitive report goes to review
  instead of being auto-closed.
- Status changes are written by a human in the console. The model never closes
  a case on its own.
- Submissions are rate limited to 8 per 10 minutes per IP; console sign-in to 6
  attempts per 10 minutes.

### Where your model key lives

The challenge asks a site to let the visitor choose the model and the key, so
the site host does not pay for inference. That is how both sites work, and it
is worth saying exactly where the key goes:

- You type the key into the site's own settings. It is kept in this browser's
  `localStorage` for that site's origin, and it is sent from your browser to the
  provider you chose (Google AI Studio, Otari or OpenRouter). No CivicPulse
  server receives it: the peer site is static, and the desk's agent page talks
  to the provider directly.
- Nothing is logged, stored on a server, or committed. `.env.local` holds the
  desk's own server-side key for the keyless report form and is git-ignored.
- The real risk of a browser-stored key is another script on the same origin
  reading it. The peer site loads no third-party scripts and no analytics, so
  the only script that can read it is the site's own.
- The key is yours and revocable at the provider at any time. If you would
  rather not use one, the desk's report form still works without a key, because
  that path runs on the server.

## Honest limits

- Agency names are real, but contact routes and response targets are
  illustrative, not contractual. A real deployment needs each agency's official
  channel and a data-sharing agreement.
- Deterministic duplicate detection is conservative: it catches near-identical
  wording, not every paraphrase. The model path widens that; a human can unlink.
- Rate limiting is per server instance. Multi-instance deployments should move
  the counter into the database or Redis.
- There is no resident account, so a resident cannot edit or close their own
  report. The public ID is the only handle.
- English only. Krio and other local-language intake is a clear next step, not
  a shipped claim.
- This is a prototype, not an emergency channel.

## Deploy

1. Push the repo and import it into Vercel (framework preset: Next.js).
2. Add `GEMINI_API_KEY` (optional) and `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`
   (recommended), plus `NEXT_PUBLIC_SITE_URL` set to the deployment URL.
3. Deploy, open `/api/health`, and confirm `storage` is `turso` and
   `persistent` is `true`.
4. Optionally set `CONSOLE_CODE` to a private value; otherwise the demo code is
   `civicpulse-demo` and is shown on the sign-in screen for judges.

No build step beyond `next build`; no background workers or cron jobs.

## License

MIT © 2026 Bernard Gamanga. See [LICENSE](LICENSE).
