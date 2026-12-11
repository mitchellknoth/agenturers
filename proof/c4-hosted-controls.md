# C4 hosted guest controls rehearsal

On December 11, 2026, the disposable Worker `agenturers-c4-controls-1211` served the API from merged #30, commit `f931fd820fc685ccfc127887a34a58eb34993512`. It used its own workers.dev hostname, static assets were omitted, and all guests and card inputs were synthetic. The [disposable configuration](../staging/c4-controls.jsonc) captures the final settings. The [guest controls runbook](../staging/README.md#guest-beta-controls) describes the application contract.

## Isolation

The Cloudflare settings API returned Match namespace `46110bbf36254cdab75e510646b976bf` and Passport namespace `d3f3b19720cf43d8a698c211ddeec302`. Both were distinct from every Durable Object namespace on the mobile study and recovery Workers. The target had four private rate-limit identifiers, 12110431 through 12110434. The two other Workers had no rate-limit bindings at inspection. Configuration changes and guest requests targeted only the disposable hostname. The operator queried the admission count with read-only SQL against its reserved Passport object.

## Observations

| UTC | Operator action and observed result |
| --- | --- |
| 18:22 | Deployed paused with a cap of two. An empty same-origin guest POST from curl returned 503 with the paused reason. An earlier Python HTTP client received an edge 403/1010 before reaching the app. |
| 18:23 | Opened admissions. One early request still saw the paused version. A subsequent 201 created the first guest. It approved a Defense card, created a pinned match, and played Guard at sequence 0. |
| 18:23 | Set match creation to one attempt per player per 60 seconds throughout the rehearsal. The initial create plus six further requests returned 200 across DFW and CMH. Four subsequent requests on a reused HTTP/2 client connection returned 429. A separate CMH request returned 429 with Retry-After 60. |
| 18:23 | Paused with one slot still available. The ledger showed one reservation. A fresh signup returned 503. The original cookie recovered the complete saved board at sequence 1 and resubmitting the original command returned its original receipt. |
| 18:23–18:24 | Reopened. A synchronized pair ten seconds after deployment received one 201 and one 503 with the **paused** reason. This pair is inconclusive for contention. A subsequent signup returned the **full** reason and SQL showed two reservations. Raised the cap to three for one more contested slot. |
| 18:25 | After 61 seconds at cap three, two clients released from one barrier competed for the final slot. CMH returned one 201 with a cookie and one 503 with the full reason and no cookie. A follow-up at DFW also returned full. |

## Operator corroboration

Pinned match `1d1a1327-cd6c-4592-baa8-3475f1fca7d2` retained copy `b7d8f8c9-ecc0-4b45-98bf-e037c960e458` with combat revision `e231302567e2bddeb3211cffbb5f4a2b6ec0277dadff9680e1ec233ac42bab02`. A read-only Match query after reconnect found exactly one move row, `(1, controls-one, guard)`, and the saved match sequence was 1 under `hollow-meridian-v1`. The response at 18:24:30 UTC accepted another creation with the same guest after the 60-second retry interval. This request reached a different location after config rollouts, so it does not determine a precise edge reset time.

| Phase | Cloudflare Worker version at 100% |
| --- | --- |
| Initially paused, cap 2 | `b4895990-91be-4f15-8c35-8a65ea206959` |
| Open, cap 2 | `c2d1d85e-89a6-44eb-a5a1-23e0a29150e9` |
| Paused with spare capacity | `11df3e3c-093d-47f5-8879-be59ff9dedec` |
| Reopened, cap 2 | `8b39c642-7d38-45d2-85e2-68fcfa3437c5` |
| Open, cap 3 | `ba446def-8d68-4511-a14e-738f98475123` |
| Final pause, cap 3 | `b83702df-ff59-4a56-844e-b75d821eaa42` |

The final settings readback reported 100% on the paused revision, stable Durable Object IDs, the four configured rate bindings and a cap of three. The reservation ledger held three. At 18:25:32 UTC a fresh signup at CMH returned HTTP 503 with “New guest admissions are paused.” The [request trace](c4-hosted-controls.jsonl) records timestamps, status and ingress location for individual scripted calls. The four HTTP/2 connection-reuse probes were recorded separately as status codes only.

The request evidence is a small functional sample. Only match creation was deliberately driven through its hosted threshold. The other three bindings were verified by configuration readback. The threshold overshoot and mixed-version response during rollout matter when choosing operator checks. This run establishes neither a production traffic ceiling nor multi-region propagation time.
