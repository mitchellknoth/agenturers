# Agenturers local MVP verification

Run from the repository root with Node 24. No external credentials, third-party services, or network beyond loopback.

```sh
npm test
AGENTURERS_DATA="$(mktemp -d)" AGENTURERS_PORT=4173 npm start
```

Open http://127.0.0.1:4173 for the browser client. Local server uses one SQLite file per match and per player and a separate practice evidence store. The directory is private test state; do not share it or include it in builds. A local Ed25519 fixture key is created there solely for the practice receipt audience. This is not a production key or a competitive entitlement. The loopback settlement tick is just a local stand-in for the Worker alarm.

The whole journey exercises issued guest credentials, protected reads and writes, an authoritative boss win, disconnection/reopen, and interruption after durable Passport credit but before the match acknowledges it. After retry, the receipt exists, the outbox is clear, and no duplicate badge or XP exists. Practice results are signed; failed submissions yield no receipt and the practice receipt cannot create a Guild match.

## Local load experiment

`node proof/measure-match.mjs 1000 1250` sends 11 ordered requests for each of 1,000 independent matches on one Node process via loopback HTTP. Each match uses a native SQLite file with WAL and FULL sync. It measures gameplay command receipt latency and generator pacing, excluding match creation, guest auth, Passport settlement, edge round-trip, city/leaderboard reads and live trials. The results are not a player-capacity guarantee.

`node proof/measure-match.mjs 750 2500` intentionally tests the burst limit. The runner counts a not-started command when the earlier command in the same match is still running; later skipped-sequence conflicts are separately recorded, not counted as independent primary failures. Compare that with independent process partitioning and a distributed runtime before selecting a release capacity.

Do not run these against real production or external services. The benchmark binds loopback and uses authored fixture commands only.
