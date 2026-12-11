# C3 staging pilot, 2026-12-11

**Failed envelope.** One contended run on the dedicated Agenturers staging Worker. No repeat, sustained or burst run followed. This result establishes no passing launch ceiling.

## Run and outcome

| Measure | Observed |
|---|---|
| Generator | One local workstation, Node 26.7.0, physical region unverified. Harness at `4ad84e577b51bf309a5d6689082d0afca566459d`. |
| Target | `agenturers-c1-staging.mitchellknoth.workers.dev`, Worker version `1cad0669-d192-4828-84ee-30555c0b8a0b` at 100% |
| Window | 18:03:06.783–18:03:44.264 UTC end to end, including 8.69 s setup, a scheduled 20 s command window and 8 s settlement grace |
| Offered workload | 20 new guests, 20 cards and 20 rooms, waves of four, eight concurrent slots maximum |
| Unique moves | 220 scheduled (11/s), 200 dispatched in window (10/s), 20 accepted (1/s including drain), 180 HTTP 409 |
| Generator | 20 same-room skips, zero global-cap skips, peak four in flight, 3.91% event-loop utilization. Scheduler lag p95/p99 2.34/2.72 ms. Command dispatch lag p95/p99 292.87/368.84 ms. |
| Latency | Successful command HTTP p95/p99 160.00/160.40 ms (20 samples). Successful slot p50/p95/p99 447.13/537.33/550.64 ms, including dependent operations. |
| Public HTTP | 282 of 380 maximum. 20 each for guest, card, creation and final board, 200 command calls and two background reads. 180/282 unexpected HTTP responses (63.83%). |
| Recovery and settlement | No retry or cursor reconnect reached. Zero completed matches. All 20 final boards were fetched, but no board reached the expected terminal state. Final Passport comparisons did not run. Eligible/ineligible rewards, exact-copy XP and badges remain unqualified. |

The saved report contains all one-second buckets and safe outcome IDs. Its SHA-256 is `5c1b8b872d9d151e8b6026869b7b50c19694c79e741f7aca9835af3057def1f0`. The generator exited 1. [Original generator output](run.json)

A post-run scan from 18:03:58 to 18:05:08 UTC made one staging settings read and 40 fixed SELECT queries. For every manifest outcome the matching room outbox and Passport receipt queries both returned zero rows. No committed pending settlement or eligible reward age was observable at scan time. The scan did not measure a peak during the command window. The empty rows are consistent with unfinished rooms. [Operator observations by match](operator.json)

## Placement and cost attribution

Cloudflare analytics for 18:03:06–18:03:45 UTC returned 282 staging Worker requests (280 DFW, two BOS), 495.246 ms of Worker CPU and zero platform errors. The client counted application-level 409s. The two staging namespaces recorded 554 requests, all at DFW, 1.25043264 GB-s, 2,557 rows read and 853 written. These aggregates are scoped to the Worker or namespaces and time window. They carry no run ID and exclude later operator work and retained storage. Physical generator placement and in-region latency qualification remain unverified. Account billing and included headroom were unavailable. Cost per completed match is undefined with zero completions. [Windowed provider usage](usage.json)

## Local diagnosis

The four-room wave revisits a room every 364 ms. Match creation and the first move occupied the initial slot longer than that interval. The original generator skipped an occupied slot but took the next action and expected sequence from the scheduled slot index. Its HTTP report retained status codes only.

On loopback workerd, holding the creation response for 650 ms with one room at four slots/s reproduced the signature. The original harness received repeated 409 responses with `sequence mismatch` and server head 1. The fix selects the next legal action and sequence from the room's confirmed moves. If a dispatched operation has an uncertain result, further dispatch to that room stops. Skips remain visible and the fixed-size window still fails when a room cannot finish. The local regression recovered the contiguous move sequence and exercised retry and reconnect after the missed slot. This explains the cascade locally. No post-fix hosted result exists.

Reproduce locally with `mise trust && mise run deps && mise exec -- node --test proof/native-c3.mjs`. The only hosted run is preserved above.
