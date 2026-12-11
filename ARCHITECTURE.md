# Scale decisions: 1,000 to 100,000 players

The game is a click/tap deckbuilder, not a walkable MMO. Keep guest practice lightweight and the authoritative online path separate. A public player count isn't a capacity model. The stress hypothesis is 100,000 daily active users, 5% concurrently online, one move per four seconds, equaling 1,250 accepted commands/sec; push for 2,500/sec bursts. At 1,000 daily actives those assumptions imply 50 concurrent players and ~12.5 moves/sec. Change the assumptions as telemetry arrives.

| Boundary | MVP design | Why |
| --- | --- | --- |
| Match | One Cloudflare SQLite Durable Object per live match. Version-pinned reducer, authenticated seats, operation ID and sequence, atomic command and outbox writes. | Independent matches scale independently. No global write lock or D1 call per move. |
| Passport | One per-player SQLite Durable Object for awards, XP and copy ownership; stable result IDs and independent settlement. | Can retry across boundaries without duplicate badges or lost acknowledged moves. The match only emits an authoritative outcome. |
| Shared world | Static/cached map and lore. Add partitioned city contributions separately from matches and settle city outcomes using reconciled idempotent events. | Popular city or chapter must not take down matches. |
| Guild evidence | Separate bounded practice/eval path with explicit scope and receipts. GitHub linkage waits for reliable attempt-bound public evidence; competitor code never executes in the service. | A trial spike must not starve gameplay, and a practice result is not a competitive credential. |
| Matchmaking and standings | Start simple. Partition matchmakers by mode/region or rating when justified. Materialize standings for reads, never put standings on the combat path. | Avoid both global serialization and splitting a small queue too early. |

The loopback package exercises SQLite and the same request handlers. The native local proof runs the configured Cloudflare bindings and alarm across a workerd restart. Use the simplest HTTP path first; test hibernating WebSockets later if polling/reconnect traffic warrants it. Add cross-object queues only when needed and dedupe delivery. Defer trading until both sides and active reservations can commit under a single transactional authority. Run release gates for restart/retry, reconnect storms, a hot city, and Guild load under match traffic, then use regional latency and cost measurements to choose capacity. Internal target for initial load gates: p95 accepted action under 250 ms and p99 under 750 ms in-region, <0.1% unexpected errors, zero duplicate or lost durable mutations.

Sources: [Cloudflare Durable Object architecture](https://developers.cloudflare.com/durable-objects/best-practices/architecture-guidance/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [Queues delivery](https://developers.cloudflare.com/queues/reference/delivery-guarantees/).
