# C3 corrected staging wave · December 11, 2026

The corrected driver at `bcf8104f12341807033aaa777c63744653261f64` passed one contended wave on the dedicated staging Worker. It dispatched 121 unique moves within 11 seconds and finished all 11 matches. This qualifies that single workload window. Sustained throughput, burst capacity, production admission limits and billed cost per completion remain unmeasured. This evidence PR used existing files and generated zero additional staging traffic or operator queries.

| Hosted observation | [First pilot](../c3-pilot/README.md) | [Corrected wave](run.json) |
|---|---:|---:|
| Matches / wave size / in-flight cap | 20 / 4 / 8 | 11 / 11 / 11 |
| Scheduled / dispatched / accepted unique moves | 220 / 200 / 20 | 121 / 121 / 121 |
| Dispatch rate / accepted rate including drain | 10.00 / 1.00 per second | 11.00 / 10.91 per second |
| Skipped slots / unexpected HTTP responses | 20 / 180 | 0 / 0 |
| Successful command p95 / p99 | 160.00 / 160.40 ms | 139.70 / 159.31 ms |
| Public HTTP requests | 282 | 209 |
| Completed matches | 0 | 11 |

The corrected generator ran from 18:12:04.598 through 18:12:29.156 UTC, including setup, 89 ms of response drain, an eight-second settlement grace and final reads. Peak concurrency reached six of eleven slots. Event-loop utilization was 4.37%. Scheduler lag p95/p99 was 1.38/1.86 ms. Actual command dispatch lag was 281.04/352.55 ms at those percentiles, including time spent waiting for match creation. All eleven retries, cursor reconnects, replay and exact-copy XP and badge comparisons succeeded.

One final scan from 18:12:47 through 18:13:22 UTC used one staging settings read and 22 outcome-filtered SQL queries. Joining by match ID gives eleven acknowledged outboxes and one matching receipt per outcome, six awarded and five unawarded. Zero remained pending at observation. The scan provides no during-window peak backlog or oldest-pending age. The generator's storage fields remain null in its original output because the operator scan ran separately. [Final operator rows](operator.json)

The generator observed 207 DFW and two BOS CF-Ray ingress labels. These describe where Cloudflare received the requests. The workstation's physical region was unverified, and these labels do not establish in-region latency or Durable Object placement. The raw corrected report SHA-256 is `ded3f91f44203edce93533118f96a7868963c4e9b6f3fd05554e13ba67f74064`. The first pilot retains its own [original report](../c3-pilot/run.json).

## Local timing calibration

Loopback workerd used the corrected driver at the same 11 moves/s. Every request was held to at least its selected response-time floor, rounded up from the first hosted pilot's successful p99s. Guest issuance used 505 ms, card registration 178 ms, creation 392 ms, commands 161 ms, Passport reads 67 ms, and board reads 523 ms. The first pilot supplied no retry or reconnect samples. The calibration used the command and board floors for those operations respectively. Fixed delays model a timing scenario and do not reproduce hosted latency distributions.

| Rooms per wave / cap | Matches | Dispatched and accepted / scheduled | Finished | Skips |
|---|---:|---:|---:|---:|
| 9 / 9 | 9 | 90 / 99 | 0 | 9 |
| 10 / 10 | 10 | 109 / 110 | 9 | 1 |
| 11 / 11 | 11 | 121 / 121 | 11 | 0 |
| 11 / 11 | 22 | 242 / 242 | 22 | 0 |

The longest serial slot combined a move, retry, reconnect and background read for a 912 ms floor. Ten rooms gave a 909 ms revisit interval. Eleven gave 1,000 ms and were the smallest passing shape tested. Both passing local runs reconciled every awarded and unawarded receipt after grace. [Nine rooms](calibration/shape-9.json) · [Ten rooms](calibration/shape-10.json) · [Eleven rooms](calibration/shape-11.json) · [Two waves](calibration/shape-22.json)

The [captured rehearsal script](calibration/rehearse.mjs) writes its outputs alongside itself. To reproduce without overwriting these captures, copy the script to an empty temporary directory and run that copy from the repository root with project dependencies installed. It starts disposable loopback workerd instances and checks the origin of every gameplay fetch.
