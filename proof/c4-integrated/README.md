# Integrated guest build · December 11, 2026

Merged main `d49e643a7a4b13c564b8ad1c9ec82c2eb72e2059` passed the hosted C1 browser journeys and C2 Chromium checks with the #30 controls enabled on **one deployment**, Worker version `85f60c9a-46c2-4b6a-9b4c-a6e4e020631a` at 100%. The only game target was `agenturers-c4-controls-1211.mitchellknoth.workers.dev`. All 17 served client assets matched the checkout byte for byte. [Served asset SHA-256 values](asset-sha256.json)

## Cohort and controls

The operator read the controls target's settings and cumulative reservation counter before opening it. MatchRoom remained `46110bbf36254cdab75e510646b976bf` and Passport remained `d3f3b19720cf43d8a698c211ddeec302` throughout. The four private rate binding IDs remained 12110431–12110434. Session code and all limiter bindings were present on the browser-test version.

| Phase | Admissions / cumulative cap | Source / signup / player / match-create, per 60 s | Reservations |
|---|---|---|---:|
| Start, `b83702df…` | Paused / 3 | 120 / 12 / 60 / 1 | 3 |
| Integrated browser run, `85f60c9a…` | Open / 16 | 600 / 20 / 120 / 6 | 13 new synthetic guests |
| Final, `83a459b4…` | Paused / 3 | 120 / 12 / 60 / 1 | 16 |

Two guests exercised imported-card journeys, two exercised keyboard journeys, eight had ready starter sessions, and one started without a cookie. The cap is cumulative. Restoring the starting cap leaves zero available slots and retains all reservations.

The operator first redeployed the original paused version. A fresh request received the paused response, but the script settings endpoint still listed the last uploaded open settings. A final API-only upload restored the original settings on both the active version and the script metadata. At 18:44:51 UTC, a fresh signup at DFW returned HTTP 503 with the paused reason and no cookie. No other guest data was inspected. [Before, test and after readbacks](controls.json)

## Journey results

- **Import, reconnect and export.** Chromium ran the 1280 px retained-recipe win and 360 px review-tab export loss. Each changed the source after launch, dropped an already accepted move response, reloaded, recovered the original command, and compared the downloaded JSON with the launched revision. Public checks validated the badge and every owned copy’s XP. Read-only SQL on these two synthetic pairs confirmed one acknowledged outbox and one Passport receipt each. The sequence-20 win awarded one player XP and one XP each to the imported Defense copy and played Cinderlance. The sequence-4 loss recorded an unawarded receipt and zero XP. The browser probe had diagnostic output added to capture only match, player, and copy IDs for these joins. [Browser checks](browser.log) · [Operator receipts and copy XP](settlement.json) · [Probe](../../client/tests/hosted_card.py)
- **Keyboard and reduced motion.** Both 1280 × 850 desktop journeys completed through export. Assertions covered focus order and visible focus, turn feedback in the Chromium accessibility tree, reconnect and retry. Reduced-motion mode also asserted no transition or animation events. Spoken screen-reader output remains unobserved. [Keyboard probe](../../client/tests/keyboard_journey.py)

## Cold-cache measurements

Chromium 151.0.7922.34 on Apple M2 Max/macOS 26.6.2, 390 × 844 touch emulation at 2× scale, cache disabled, 4× CPU slowdown, 100 ms added latency and 1.6/0.75 Mbit/s down/up. All eight ready-starter runs and 160 accepted inputs were included. [Raw performance observations](performance.json) · [Probe and metric definitions](../c2-staging-performance.md)

| Gate | Integrated build | Budget |
|---|---:|---:|
| Largest first-playable route, encoded | 16,640 B | ≤350 KiB |
| Largest decoded static total | 37,513 B | ≤1 MiB |
| Slowest first accepted legal move, ready guest | 2.345 s | ≤3 s |
| Pointer-down to local feedback, p95 | 23.6 ms | ≤100 ms |

Command request to acknowledgment p95 was 245.2 ms. The separate first visit received its first acknowledgment at 2.414 s. Import-to-preview p95 was 58.3 ms for the sample, 27.6 ms for paste and 20.7 ms for a selected Skill file. File acquisition and human deliberation were outside those timings.

This qualifies the named build on Chromium under this profile. Physical iOS Safari, Android Chrome, first-time human usability, seven-day session expiry in real time and limiter thresholds were outside this run. The [prior controls rehearsal](../c4-hosted-controls.md) covers the targeted limiter and contested-cap tests. The [C3 workload result](../c3-corrected-wave/README.md) remains the only measured passing hosted traffic envelope. This browser qualification made no change to the launch ceiling.
