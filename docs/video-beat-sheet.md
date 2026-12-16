# Video beat sheet: CivicPulse, two agentic sites

Target: **1 min 55 s**, hard cap 2 min. Browser only, no slides, no AI narration.
You talk over it in your own words; this sheet is beats, shots and numbers, not a script.

## Before you record

- Open two browser windows side by side, or use one and switch: Lumley site and the CivicPulse desk.
- Peer site: `https://civicpulse-lumley.vercel.app`
- Desk: `https://civicpulse-agentic.vercel.app/ask`
- The Lumley assistant needs your own model key. Add it once in its settings **before recording**, so the key prompt never appears on camera, and never show the key itself.
- Have a case page URL ready to open (file one case in a rehearsal; note the `CP-XXXXXX` ID).
- Screen resolution 1280×720 or 1920×1080, browser zoom 100%, no bookmarks bar, no other tabs.
- Record system audio only, or your mic alone. No music.
- If one of the two sites hangs on load, that is this network being handed a bad Vercel edge IP, not the site: reload once or twice and it comes back. Record only after a clean load.

## Beats

| Time | What is on screen | What you do | What you say (your words) |
| --- | --- | --- | --- |
| 0:00–0:10 | Lumley page, notices visible | Scroll the notices slowly once | A neighbourhood association can tell you the tanker comes on Tuesday. It cannot fix a burst pipe — and the person with the problem usually has no way to reach the agency that can. |
| 0:10–0:22 | Zoom out to show the desk tab | Point at the two URLs, then the two tabs | So I built two websites that talk to each other as agents. Neither one is an API behind a login: both publish their agent as plain files at their own address. |
| 0:22–0:28 | Desk page `/ask` | Show the address bar: `/ask` | This is the CivicPulse desk in Freetown. It runs five agents — intake, duplicate scan, verification, routing, follow-up — and you watch every step. |
| 0:28–0:50 | Lumley page, chat | Ask: “What's on this week?” then: “The standpipe on my street in Lumley has been dry since Monday, four days now.” | The Lumley site only knows its own notices. For a civic problem it does one thing: it hands the problem to the desk next door. Watch what happens before anything is sent. |
| 0:50–1:00 | Consent card | Point at the host name and the quoted text, then click **Allow** | That is the whole permission model. A card names the other site, shows the first 140 characters of what will be sent, and nothing leaves until I allow it. |
| 1:00–1:10 | Desk confirmation window | Read the exact text, then click **File this report** | The desk opens its own window on its own origin — not inside the neighbourhood page — and shows the exact words its five agents will read. I confirm there, not in the chat. |
| 1:10–1:22 | Chat replies with case ID | Point at `CP-…`, the agency and the response target | Back in the chat I get a case ID, the agency and a response target. That is a real case, and it survives a redeploy. |
| 1:22–1:32 | Case page `/reports/CP-…` | Scroll the timeline and the trace | Every case has a public page with the full audit trail: what each agent decided, in what order, and why. The desk records and routes; it does not claim an agency has fixed anything. |
| 1:32–1:48 | Desk `/ask` | Ask one question (snapshot), then file a short report and let the trace draw | The desk works on its own too. The same five agents run here, and the browser draws the trace while they work. |
| 1:48–1:56 | Numbers card, then both pages | Show the measured table | Across 17 labelled reports, every one reached the right desk, all three repeats were linked and none wrongly, both spam reports were stopped and no real report was, and the median turnaround was 11.6 seconds. |
| 1:56–2:00 | Two tabs, both home pages | Stop | Two origins, one consent card, one write window. The visitor's own model key does the work, so a community site can afford to join the agentic web. |

## Numbers to say (from `MEASUREMENTS.md`, three runs)

- Category accuracy: **100%** (all 15 labelled reports; 2 spam excluded)
- Routing accuracy: **100%** (14 dispatched, each to a desk that handles the category)
- Dedupe precision / recall: **100% / 100%** (3 repeats, no false links)
- Spam rejected, false rejections: **2 of 2 / 0 of 15**
- Median time from submit to finished case: **11.6 s** (runs: 10.5–12.2 s; p95 18.4 s)
- Say "three runs" if asked: these are the median of three runs, not one good run.

## Do not say

- “The agency has been notified / will fix it.” The prototype records and routes; it sends no email or call.
- “Guaranteed”, “real-time”, “AI-powered” as a boast. Say what happens, not what it feels like.
- Any phone number, email or key on screen.
- “Free” about the model. The visitor's key pays for inference; the site pays for nothing.

## Rehearsal checklist

1. File one case end to end and open its case page; note the ID.
2. Reload the desk and confirm the case page still loads (this is the persistence proof).
3. Rehearse the 0:28 question wording until the assistant answers in one turn.
4. Record 2 takes; keep the one where the consent card and the desk window are both readable.
5. Export 1080p, check the audio peaks, upload as **Public** on YouTube, no music track.
