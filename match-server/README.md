# Authoritative Hollow Meridian match

Run `node --test *.test.mjs` in this directory with Node 24. The Worker uses a private SQLite Durable Object named by a server-generated match UUID. Public routes expose one human seat against the deterministic boss.

## HTTP and private bindings

- POST /matches accepts an empty body. Ingress authenticates via Passport, selects actual owned instances of the giltwing, vaultback and cinderlance starter definitions, and pins their IDs. Issue guests with the exported definitions array. A missing starter returns 409. Retrying creation creates a new match.
- POST /matches/{id}/commands accepts only {commandId,expectedSeq,action}. IDs are 1–64 ASCII letters, digits, underscores or hyphens. Actions are mark, strike, guard and end. A successful response contains the assigned seq and commandId. Replay an identical command to recover its original receipt. Changed content with the same ID or a stale sequence returns 409. The body limit is 4 KiB.
- GET /matches/{id}?after=0 returns the current snapshot, head sequence, rules version, pin and up to 100 ordered {seq,action} entries after the cursor. Advance the cursor to the last returned seq for the next page. The reducer snapshot uses card keys. Settlement translates the first play of each key into its pinned owned copy ID.
- Supply an issued guest credential as a Bearer header or the __Host-agenturers cookie. Browser cookie mutations require a same-origin Origin header. The host issues Secure, HttpOnly, SameSite cookies and must rate-limit creation and authentication. The client cannot select a seat or supply match verdicts. The current ingress authenticates with Passport on each request. Count this RPC separately from command writes.
- The private MATCHES namespace exposes create(id,owner,roster,pin), command(owner,input) and read(owner,after). The trusted core constructor accepts a row-returning SQL executor and synchronous transaction callback. In-process proof callers must pass a roster such as {'copy-giltwing':'owned-g','copy-vaultback':'owned-v','copy-cinderlance':'owned-c'} to create. An absent roster fails closed.
- Public creation uses casual mode. To enable a Guild route, resolve the authenticated agent, revision, mode and equipment server-side, call createLoadoutService(verifier).pin before creation, and supply the result as the fourth create argument. The core persists the pin, consumes the shared charge inside the action transaction, and reuses the same entitlement replay for authoritative effects. Retain immutable implementations for each rules version when adding future rules.

## Ordering and delivery

The accepted sequence, command receipt, resulting snapshot and terminal outbox row share one local SQLite transaction. Illegal moves and retries leave them untouched. Before accepting a command the object ensures an alarm exists. The alarm reads an outstanding row, schedules another wake before delivery and calls PASSPORTS.getByName(owner).settle(body). The body contains version 1, encounterId hollow-meridian, outcomeId match-{UUID}, won and ordered unique playedCopyIds. Only an acknowledgement for that outcome marks the row delivered. A lost acknowledgement repeats the same payload. Passport deduplicates receipts in its own transaction. Match command processing never awaits a reward write.

## Capacity and measurement

Size by active matches and action rate. At 100,000 registered players, 5% simultaneously active and one move per four seconds implies 1,250 action requests per second. Add authentication, reconnect reads, new matches, alarm checks and terminal deliveries separately. One object serializes each encounter. Independent encounters and player passports use independent object names.

Before release, exercise the full Worker path with distributed clients, cold and warm objects, hot-seat retries, burst reconnects, both terminal outcomes and a slow Passport. Measure accepted commands per second, p50/p95/p99 latency, error and conflict rates, rows/bytes per match, alarm requests and age of pending outcomes. Record load-generator saturation and persistence settings. Reconcile unique terminal IDs and XP after retry storms. Measure completed-match retention before choosing archival policy. No account or runtime capacity is established by the native SQLite tests.

The local Wrangler config co-locates Passport for integration. Reconcile namespace ownership with the hosting Worker before a deployment. The native local proof exercises both bindings, normal alarm settlement and persistence after runtime restart. Forced eviction, interrupted alarm delivery, deployed isolation and edge capacity still need verification.
