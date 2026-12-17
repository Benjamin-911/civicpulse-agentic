# Submission draft: Open Agentic Web Challenge 2027

Working copy, not final copy. Edit it into your own words before pasting into
Devpost. The numbers come from `MEASUREMENTS.md` (three runs).

---

**Project name:** CivicPulse: a desk that publishes its agents

**Tagline:** One report. Five agents. Two websites that agree before anything is sent.

**Live desk:** https://civicpulse-agentic.vercel.app
**Live peer site:** https://civicpulse-lumley.vercel.app
**Repos:** https://github.com/Benjamin-911/civicpulse-agentic ·
https://github.com/Benjamin-911/civicpulse-lumley

## What is new since 11 November 2026

The rules ask an existing project to explain how it was significantly updated
during the submission period. CivicPulse the idea predates it; this entry is a
different codebase, deployed separately, and the work below was all done after
11 November 2026.

- **A published agent on the desk.** `agent-manifest.json`, a HOCON network
  definition compiled by a build script with a 5,000-character instruction
  budget, `links.json`, an action bridge and a browser runtime. Before this, the
  desk was only a server-rendered app.
- **A second origin.** The Lumley Community Association site, a static peer with
  its own manifest, network, bridge and assistant, which calls the desk.
- **The agreement machinery.** The consent card (partner name plus the first 140
  characters), the desk's own confirmation window on its own origin
  (`frame-ancestors` only for `/bridge/*`), the `callerOrigins` allow-list, and
  `file_report` as the single irreversible write.
- **Persistence and honest storage.** A separate Turso database, `/api/health`
  reporting `storage` and `persistent`, and a `file:` URL reported as `file`
  rather than `turso`.
- **Measurement.** A 17-report labelled harness, three retained runs, and the
  fixes they exposed: a link floor before a model duplicate can cancel a
  dispatch, streetlights assigned to the roads desk, "street" removed as a
  road-defect keyword, and a third model attempt with backoff.
- **Resilience.** A retry on a dropped fetch of a partner's published files, so
  one bad request on a mobile link does not end a resident's report.

The original Zyrelyx entry stays live and unchanged at
https://civicpulse-ten-lilac.vercel.app, so judges of either event see a stable
build.

## Inspiration

I live in Freetown. When a pipe bursts or a drain blocks, the report goes into a
phone call, a WhatsApp group or a Facebook post. Nobody owns it, nobody can see
it, and nobody calls back. The same burst pipe is reported five times, a crew is
sent twice to one junction and not at all to the next street.

The first version of CivicPulse, built for the Zyrelyx hackathon, turned one
message into a case with an ID, an agency and a clock. For this challenge I
wanted to answer the next question: **what happens when a neighbourhood site,
not the resident, is the one that notices?** A community association knows the
tanker schedule and the clean-up rota, but it cannot fix a pipe. It needs to hand
one problem to a desk that can — across two independent websites, with the
resident's agreement, and without either site holding the other's keys.

## What it does

Two origins, each publishing its own agent:

1. **The Lumley Community Association** answers from its own notices: this
   week's clean-up, the water tanker, the members' meeting, youth football. When
   a visitor describes a civic problem, the assistant does not pretend to fix
   it. It offers to hand the problem to the CivicPulse desk.
2. **The CivicPulse desk** runs five agents — intake, duplicate scan,
   verification, routing, follow-up — and gives the report a public case page
   with the whole trace.

What the visitor sees:

- A **consent card** naming the other site and showing the first 140 characters
  of what will be sent. Nothing leaves until they allow it.
- The desk then opens **its own confirmation window on its own origin**, showing
  the exact words the five agents will read. The resident files or cancels there.
- The chat gets back the case ID, the category, the agency and a response
  target, and links the public case page.

## How I built it

**Each site publishes its agent as files.** `agent-manifest.json`,
`<network>.network.json`, `links.json`, an action bridge and a runtime. There is
no agent server to keep warm and no per-site SDK: another origin fetches the
manifest, then the network definition, then the coded tools, and runs them in
the visitor's browser.

**The network is written in HOCON and compiled.** A build script checks the
manifest against the network, enforces a 5,000-character instruction budget per
agent, and writes the bridge. The desk's public network has two agents — a front
assistant and an agency guide — because the five-agent pipeline stays
server-side, where it writes the trace. Duplicating it in the browser would be
theatre.

**Reads are shared; the one write has its own window.** The desk shares
`get_desk_snapshot`, `find_open_cases`, `get_case` and `list_agencies` with any
origin (`Access-Control-Allow-Origin: *`). `file_report` is marked
`irreversible` and is a partner write: the caller's page opens the desk's
`/bridge/file-report-window` on the desk's origin, the desk frames it
(`frame-ancestors *`) while every other page keeps `X-Frame-Options: DENY`, and
the action resolves when the window closes. The caller origin is checked against
a short list.

**The key is the visitor's.** The peer site is static; messages go to the
provider the visitor configures and the key stays in their browser. The desk
also keeps a server-side path, so a visitor without a key can still file a
report through the form.

**Cases persist.** libSQL locally and Turso in production. `/api/health` reports
the mode, so the demo never pretends to be persistent when it is not.

## Challenges

- **Two independent origins, one agreement.** The hard part was not the model;
  it was deciding where the write is confirmed. Confirming inside the caller's
  popup would have let a neighbour site borrow the desk's authority. Confirming
  in the desk's own window keeps the agreement on the site that owns the write.
- **A rate limit that does not punish a partner.** Submissions are limited per
  IP; a shared household or a partner relay needs a different budget. That is
  still a rough edge.
- **Honest failure.** Every agent has a deterministic path. If the model is slow
  or unavailable, the step says so and the case still reaches a desk. That made
  the trace useful in a place where a request can take 20 seconds.

## Accomplishments

On 17 labelled reports filed through the public API, three runs of the current
build:

- 100% category accuracy (all 15 real reports; the 2 spam reports are scored only
  for rejection)
- 100% routing accuracy — every dispatched case reached a desk that owns the
  category
- dedupe precision 100% and recall 100%: all 3 repeats linked, no false links
- 2 of 2 spam reports rejected, 0 of 15 real reports wrongly rejected
- median 11.6 s from submit to a finished case (runs: 10.5 s, 11.6 s, 12.2 s;
  95th percentile 18.4 s)

Both sites are live and callable: the skill's `check_partner.mjs` loads every
public file from a cold start and confirms another origin can call each network.

## What I learned

The agentic web is less about agents talking and more about **who is allowed to
say yes**. The consent card and the confirmation window are the product; the
model is the easy part. A site that publishes its agent as plain files is
cheaper to run than one that hides it behind an API key, and a resident can see
the boundary.

## What's next

- Let the desk's window be reopened from the chat after filing, so a resident can
  keep the case link without copying it.
- A partner budget for submissions, separate from the resident rate limit.
- Krio intake, with the same trace.
- A second peer with a different problem, to prove the desk is not hard-coded to
  one association.

## Honest limits

The prototype records and routes cases; it sends no email or call to an agency,
and the agency contact routes and response targets are illustrative. It is not
an emergency channel. The peer site needs the visitor's own model key; the desk
works without one.

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Gemini Flash Lite, libSQL,
Turso, Zod, Vercel.

## How to try it in two minutes

1. Open the desk: https://civicpulse-agentic.vercel.app — submit **Burst pipe**
   and watch five steps stream in. Open the case page.
2. Open the peer: https://civicpulse-lumley.vercel.app — add your own model key
   in the assistant's settings, ask what is on this week, then say the standpipe
   has been dry since Monday.
3. Allow the consent card, check the exact words in the desk's window, and file.
   The chat returns a case ID and a case page that survives a redeploy.
