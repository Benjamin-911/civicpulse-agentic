# Video beat sheet: CivicPulse, two agentic sites

Recorded cut: **1 min 40.5 s** (1:40.5), hard cap 2 min. Browser only, no slides,
no AI narration, no music. The visuals are already recorded and cut into a silent
1080p file; you record the voice in your own words, and the two are synced.

The two sites are live:

- Lumley peer: `https://civicpulse-lumley.vercel.app`
- CivicPulse desk: `https://civicpulse-agentic.vercel.app`

## What is on the silent cut

Every frame is the real site running in Chrome at 1920×1080, 30 fps. Two places
are compressed rather than cut away, and say so on screen:

- The waits for the agents are sped up (4× on the notices agent, 2× on the desk
  typing, 3× on the desk agents working).
- The desk's own confirmation window was recorded at 700×650 and is shown as a
  window card on the sites' paper colour, captioned with the address it is on.

The cases on screen are real cases filed during recording:

- `CP-BBE9E8` — the Lumley handover: a standpipe dry since Monday morning. It is
  routed to Guma Valley Water Company and carries a **Duplicate Link** to
  `CP-79A492`, the earlier dry-standpipe case it repeats. That line is real
  output; you may mention it or leave it unremarked.
- `CP-2B3224` — filed directly at the desk's own assistant: a streetlight on Bai
  Bureh Road in Kissy out for four nights, routed to Freetown City Council —
  Roads & Lighting.

The closing card repeats both URLs and both repositories.

## Beats

Times are from the silent cut (`timeline.json`). The words column is a prompt,
not a script: keep your own wording, aim for about 230–270 words in total, and
let a card breathe instead of racing it.

| Time | What is on screen | Cue | What you say (your words) |
| --- | --- | --- | --- |
| 0:00–0:11.8 | Lumley home page, not the chat yet | Fades in from paper. A question about this week's notices is typed into the Lumley assistant and sent. | A neighbourhood association can tell you the tanker comes on Tuesday. It cannot fix a burst pipe. And the person with the problem usually has no way to reach the agency that can. |
| 0:11.8–0:14.3 | The answer is being looked up | The wait is played at 4×. | So I built two websites that talk to each other as agents. Neither is an API behind a login: both publish their agent as plain files at their own address. |
| 0:14.3–0:25.7 | Notices answer, then a real problem is typed | The notices answer appears. Then: “The standpipe on my street in Lumley has been dry since Monday morning, four days now.” | The Lumley site only knows its own notices. For a civic problem it does one thing: it hands the problem to the desk next door. Watch what happens before anything is sent. |
| 0:25.7–0:34.1 | Consent card, then **Allow** is clicked | The card names the desk, shows the first 140 characters, and says what will be sent. Allow is clicked at about 0:32. | That is the whole permission model. A card names the other site, shows the start of what will be sent, and nothing leaves until I allow it. |
| 0:34.1–0:38.5 | Chat prompts to open the desk's own window | The prompt is visible; **Open** is clicked at about 0:37.4. | Then the desk opens its own window on its own address — not inside the neighbourhood page. |
| 0:38.5–0:47.4 | Desk confirmation window (window card, caption names the host) | Exact text, area, category, what happens next. **File the report** is clicked at about 0:43.4. Then the filing message appears. | The desk shows the exact words its five agents will read, and what happens next. I confirm there, not in the chat. |
| 0:47.4–0:58.0 | Back in the chat: the reply with case `CP-BBE9E8` | Reply appears at about 0:48.7: Water, High, Guma Valley Water Company, response target, Duplicate Link. It is held on screen to 0:58. | Back in the chat I get a case ID, the agency, and a response target. That is a real case. Every case also gets a public page with its full trace: what each agent decided, in what order, and why. |
| 0:58.0–1:07.8 | Public case page `/reports/CP-BBE9E8` | Scrolls to the timeline and trace, holds at the bottom, then back to the top. | The desk records and routes. It does not claim an agency has fixed anything. |
| 1:07.8–1:13.0 | Desk `/ask` page | The page is shown, a short streetlight report is typed and sent (2×). | The desk works on its own too. It runs five agents: classify, duplicate scan, verify, route, follow up. |
| 1:13.0–1:16.8 | Desk confirmation dialog | Exact report text, category, what happens next. **File the report** is clicked at about 1:16.5. | The same rule holds here: I confirm in the desk's own dialog before anything is filed. |
| 1:16.8–1:18.6 | Agents at work (3×), then the desk reply `CP-2B3224` | Spinner while the agents run, then the reply: Roads & lighting, Urgency Normal, Freetown City Council — Roads & Lighting, Response Target 20 Dec 2026. Held to 1:25.5. | The browser draws the trace while they work, and the reply comes back with a case ID and a route. |
| 1:25.5–1:34.5 | Numbers card: “Measured, not claimed” | Hold on the table. Read slowly; 9 seconds. | Across 17 labelled reports, every one reached the right desk, every dispatch went to an agency that owns the category, all three repeats were linked and none wrongly, both spam reports were stopped and no real report was, and the median turnaround was 11.6 seconds. |
| 1:34.5–1:40.5 | Closing card: “Two sites, one handover” | Both URLs, both repos, both case links. Fades out. | Two sites, one consent card, one window that writes. The visitor's own model key does the work, so a community site can afford to join the agentic web. |

## Numbers to say (from `MEASUREMENTS.md`, three runs)

- Category accuracy: **100%** — 17 of 17 labelled reports on the right desk
- Routing accuracy: **100%** — 14 of 14 dispatches to an agency that owns the category
- Duplicate linking: **3 of 3** repeats linked, no false links
- Spam rejected: **2 of 2**; real reports wrongly rejected: **0 of 15**
- Median time from submit to finished case: **11.6 s** (runs: 10.5–12.2 s; p95 18.4 s)
- Say "three runs" if asked: these are the median of three runs, not one good run.

## Do not say

- “The agency has been notified / will fix it.” The prototype records and routes;
  it sends no email or call, and the desk reply says so on screen.
- “Guaranteed”, “real-time”, “AI-powered” as a boast. Say what happens.
- Any phone number, email or model key.
- “Free” about the model. The visitor's key pays for inference; the site host
  does not pay for LLM calls. Say that the desk's report form also works without
  a key.

## Recording the voice

1. Quiet room, phone or mic close to your mouth, no music or background audio.
2. One take per beat is fine; two is better. Pauses and fluffs are easy to cut.
3. Send the recording as WAV or M4A (no need to match the video length exactly).
4. The assistant trims each beat to its slot, syncs it to the silent cut,
   exports the final 1080p MP4 with your audio, and uploads it **Public** on
   YouTube with no music track.
