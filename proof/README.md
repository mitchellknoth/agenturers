# Agenturers local MVP verification

Run from the repository root with Node 24. No external credentials, third-party services, or network beyond loopback.

```sh
npm test
AGENTURERS_DATA="$(mktemp -d)" AGENTURERS_PORT=4173 npm run start:legacy
```

Open http://127.0.0.1:4173 for the browser client. Local server uses one SQLite file per match and per player and a separate practice evidence store. The directory is private test state; do not share it or include it in builds. A local Ed25519 fixture key is created there solely for the practice receipt audience. This is not a production key or a competitive entitlement. The loopback settlement tick is just a local stand-in for the Worker alarm.

The whole journey exercises issued guest credentials, protected reads and writes, an authoritative boss win, disconnection/reopen, and interruption after durable Passport credit but before the match acknowledges it. After retry, the receipt exists, the outbox is clear, and no duplicate badge or XP exists. Practice results are signed; failed submissions yield no receipt and the practice receipt cannot create a Guild match.

## Native Worker

`mise run dev` starts Wrangler on loopback using `match-server/wrangler.jsonc`. Its v1 migration declares both MatchRoom and Passport as SQLite Durable Objects. The HTTP entry point uses the private bindings for guest creation, authentication and commands. Only MatchRoom calls Passport settlement. Keep this development API on loopback.

To play through the API, send an empty `POST /guest` with an Origin matching the Worker URL. Carry the returned cookie and Origin through an empty `POST /matches`. Send `{"expectedSeq":0,"commandId":"first","action":"mark"}` to `POST /matches/{matchId}/commands` and read the snapshot with `GET /matches/{matchId}`. Stop the dev task and restart it with the same state directory and cookie to resume.

`mise run test` installs the locked dependencies, runs the Node suite and then exercises the same routes under workerd. The native test stops Wrangler, starts a new runtime with the same temporary storage, and checks the saved match, Passport and owned copy IDs. It finishes the encounter and waits for the MatchRoom alarm to credit the player, badge and played copies through Passport RPC. It uses an OS-selected port and deletes only the directory it created. Restart covers local process replacement. Forced eviction and staging recovery have separate gates in [the release spec](https://github.com/mitchellknoth/agenturers/issues/11).

The settlement proof uses a fresh guest and match for each interruption in a local Worker. Its test-only entry point holds the real Passport RPC before credit or after the credit transaction commits, then throws. While delivery is held, the terminal move must return its receipt and the outbox must retain the outcome. The test waits for the real MatchRoom alarm to retry and acknowledge it. Each win must leave one receipt and badge, one player XP, one XP each on the played Vaultback and Cinderlance copies, zero XP on the unplayed Giltwing, and no pending outcome.

### Operator settlement evidence

Run `mise trust && mise run test` for the same Node and native fault cases as the Verify workflow on pull requests and pushes to main. In the native step, look for the B2 dropped-response and recovery diagnostics and both B3 held/recovered pairs. Each B3 pair includes the same server-generated outcome ID before and after redelivery. The held report includes the oldest pending settlement across local MatchRooms at the time of the scan.

To inspect an existing local Wrangler run, use Node 24 from the repository root:

```sh
mise exec -- node proof/settlement-report.mjs "${AGENTURERS_DATA:-match-server/.wrangler/state}"
mise exec -- node proof/settlement-report.mjs "${AGENTURERS_DATA:-match-server/.wrangler/state}" "match-<match UUID>"
```

The first command reports the pending count, oldest outcome ID, commit time (Unix milliseconds), and age in milliseconds. Use an outcome ID from that report or the terminal match UUID with the `match-` prefix for the second command. Its trace shows the durable outbox commit, whether the MatchRoom acknowledged delivery, and each matching Passport receipt's award bit. A receipt alongside an unacknowledged outbox row means credit was recorded and delivery still awaits acknowledgment. An empty receipt list means the scan found no matching receipt.

The command opens the configured local MatchRoom and Passport SQLite files read-only. Only server-generated outcome IDs, timestamps, counts, acknowledgment flags and award bits appear in the report. Stop the local Worker for a stable cross-room snapshot, or supply a consistent copy of its complete state directory including SQLite WAL files. Live scans can observe rooms at different instants. Older outbox rows have no recorded commit time. If any are pending, the report lists their IDs in `unknownAgeOutcomeIds` and leaves `oldestPending` null because their ages cannot be ranked. Hosted deployment monitoring is outside this native proof.

## Local load experiment

`node proof/measure-match.mjs 1000 1250` sends 11 ordered requests for each of 1,000 independent matches on one Node process via loopback HTTP. Each match uses a native SQLite file with WAL and FULL sync. It measures gameplay command receipt latency and generator pacing, excluding match creation, guest auth, Passport settlement, edge round-trip, city/leaderboard reads and live trials. The results are not a player-capacity guarantee.

`node proof/measure-match.mjs 750 2500` intentionally tests the burst limit. The runner counts a not-started command when the earlier command in the same match is still running; later skipped-sequence conflicts are separately recorded, not counted as independent primary failures. Compare that with independent process partitioning and a distributed runtime before selecting a release capacity.

Do not run these against real production or external services. The benchmark binds loopback and uses authored fixture commands only.

## Reviewed guest browser proof

Point `QUEST_URL` at a same-origin client and native Match/Passport Worker. Run
`python client/tests/hosted_card.py` with Playwright and Chromium installed.
Set `CHROMIUM_BIN` to use an existing Chromium executable. For the local
`agenturers-match-local` Wrangler configuration, set `AGENTURERS_NATIVE_STATE`
to its persist directory and use Node 24 on PATH to check the acknowledged
outbox and receipt for both browser outcomes.

The proof opens two fresh guest sessions. It changes the original review
after launch, drops an accepted command response, reloads, retries the same
command, finishes the match, and downloads the launched revision. One guest
chooses to retain the recipe in the match tab and then forgets it. The other
exports from the original review tab. The proof checks request bodies,
URLs, console text, and the XP of each owned copy.

## Desktop keyboard and reduced motion

Run `QUEST_URL=http://127.0.0.1:8788 python client/tests/keyboard_journey.py`
against the packaged staging Worker (or set the hosted origin). Install Python
Playwright and Chromium first. The proof uses desktop Chromium in both motion
modes. It traverses controls with Tab and activates them from the keyboard
through private practice, a guest match, reconnect, receipt retry and download.
It reads the Chromium accessibility tree for the turn announcement and watches
for animation and transition events under reduced motion. Spoken output with
assistive technology, physical mobile devices and the profiled performance
budgets require separate observations.

For regional authenticated traffic, reconnects, settlement audits and proposed request budgets, see the [C3 load measurement](c3.md).

## Rollback and restore

The [C4 runbook](c4-recovery.md) includes a disposable native rehearsal, the criteria for reconciling restored outcomes, and the remaining hosted operator steps.

The [C4 operator beta-readiness record](c4-beta-record.md) summarizes tested profiles, pause criteria, operator roles and outstanding decisions.
