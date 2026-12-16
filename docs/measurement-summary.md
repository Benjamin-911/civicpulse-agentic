# CivicPulse desk: measurement summary

3 full run(s) of 17 labelled reports, through `POST /api/reports` on a production build over a throwaway file database. Model: `gemini-flash-lite-latest`. Each run starts from an empty database, so dedupe is scored against cases filed earlier in the same run.

## Per run

| Measure | Run 1 | Run 2 | Run 3 | Median | Range |
| --- | --- | --- | --- | --- | --- |
| Category accuracy | 100% | 100% | 100% | 100% | 100%–100% |
| Routing accuracy | 100% | 100% | 100% | 100% | 100%–100% |
| Dedupe precision | 100% | 100% | 100% | 100% | 100%–100% |
| Dedupe recall | 100% | 100% | 100% | 100% | 100%–100% |
| Spam rejection | 100% | 100% | 100% | 100% | 100%–100% |
| False rejections (of 15 real) | 0 | 0 | 0 | 0 | 0–0 |
| Median time to a finished case | 11.6 s | 10.5 s | 12.2 s | 11.6 s | 10.5 s–12.2 s |
| 95th percentile | 17.0 s | 19.7 s | 18.4 s | 18.4 s | 17.0 s–19.7 s |
| Cases with a model fallback | 4/17 | 8/17 | 7/17 | 7/17 | 4/17–8/17 |

## Per case across runs

| Case | Expected | Category right | Route right | Repeat handled | Median time |
| --- | --- | --- | --- | --- | --- |
| w1 | water / guma | 3/3 | 3/3 | no link 3/3 | 9.2 s |
| w2 | water / guma | 3/3 | 3/3 | linked 3/3 | 10.5 s |
| g1 | waste / fcc-waste | 3/3 | 3/3 | no link 3/3 | 12.6 s |
| r1 | roads / fcc-roads | 3/3 | 3/3 | no link 3/3 | 9.6 s |
| e1 | electricity / edsa | 3/3 | 3/3 | no link 3/3 | 14.4 s |
| h1 | health / mohs | 3/3 | 3/3 | no link 3/3 | 12.1 s |
| w3 | water / guma | 3/3 | 3/3 | no link 3/3 | 14.0 s |
| d1 | waste / fcc-waste | 3/3 | 3/3 | no link 3/3 | 12.3 s |
| g2 | waste / fcc-waste | 3/3 | 3/3 | linked 3/3 | 9.7 s |
| r2 | roads / fcc-roads | 3/3 | 3/3 | no link 3/3 | 14.9 s |
| s1 | other / fcc-general | 3/3 | — | — | 2.7 s |
| e2 | electricity / edsa | 3/3 | 3/3 | no link 3/3 | 11.1 s |
| w4 | water / guma | 3/3 | — | no link 3/3 | 14.8 s |
| o1 | other / fcc-general | 3/3 | 3/3 | no link 3/3 | 11.6 s |
| g3 | waste / fcc-waste | 3/3 | 3/3 | no link 3/3 | 15.3 s |
| r3 | roads / fcc-roads | 3/3 | 3/3 | linked 3/3 | 15.6 s |
| s2 | other / fcc-general | 3/3 | — | — | 8.2 s |

## Read this with the limits

- The set is small: 17 reports, 3 repeats, 2 spam, 1 deliberately vague. A single run moves several points.
- Reports are filed without a category, so intake classifies them and a category error can cascade into the route.
- Dedupe is scored on the 3 repeats and the other 14 reports: a link on a non-repeat is a precision error.
- If the model is unavailable, an agent records a fallback and the deterministic path handles that step. Those runs are kept, not filtered.

## What changed before these runs

An earlier build of the same set scored 87–93% on category and routing and 67–100% on dedupe. The failures it exposed were fixed before the runs above: streetlights are now explicitly the roads desk's, "street" is no longer a road-defect keyword (it was sending a noise complaint to Roads), a weak model link can no longer cancel a dispatch, and the model gets a third attempt. The earlier runs are kept in `measurements/`.

Raw runs: `measurements/*.json` (one file per run, full trace per case).
