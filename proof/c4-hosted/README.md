# C4 hosted rollback and recovery · December 11, 2026

One synthetic, casual starter match crossed a real application upgrade and rollback on Cloudflare, then recovered from a paired Match and Passport checkpoint. The restored match resumed at sequence 2. Replaying its 17 later moves reproduced the same victory, badge, and exact-copy XP with one acknowledged outbox and one awarded receipt.

## Isolation and controls

Before issuing either synthetic guest, the operator confirmed the Worker name was unused, allocated SQLite classes, then read back these distinct namespace IDs. Only the study Worker's binding metadata was read. Its game API and guest objects received no rehearsal requests.

| Binding | Disposable Worker `agenturers-c4-recovery-1211a` | Existing study Worker |
|---|---|---|
| MatchRoom | `2f511c66298041de82bd250a9dd99285` | `1d0136be222646d8a13adf30a0a09059` |
| Passport | `ca4067d360d04016bb4ecbb68e42f2f0` | `f70f0067aa114896a6b644340f050a1e` |
| Private coordinator | `f1431109723e4ff99658a583cbeeace0` | — |

The default HTTP handler always returned 404. Both workers.dev and preview URLs were disabled. A private coordinator called each historical application's authenticated ingress in-process. A second synthetic guest's read and command against the owner's match returned 403. The original app version pinned the three starter copy IDs and rules version. Its entitlement pin was null.

An initial cron configuration produced no observed progress while the operator waited. The operator removed it and advanced each stage using a temporary management-API-triggered Workflow with a private binding to the coordinator. Version-gated invocations during upgrade propagation could complete without changing state. The coordinator serialized transitions. With no public traffic or independent game writer, it checked for unacknowledged settlement, cleared the affected Match and Passport alarms, and verified both alarms were null before taking either bookmark. It repeated that check before the restore and after final settlement.

## Application rollback

| Step | Application source | Cloudflare Worker version | Evidence |
|---|---|---|---|
| Create and play Guard | B4 `44a07b4` | `fb2a4134-88f4-410c-9f5d-9c790d596440` | Sequence 1, three owned copy IDs and `hollow-meridian-v1` recorded. |
| Upgrade and play Strike | `d4fd563` | `31923f7a-16fb-4ca7-b874-757ec9b81d17` | Full snapshot survived. Guard retry returned its original receipt. Strike advanced to sequence 2. |
| Roll back at 100% | B4 `44a07b4` | Original `fb2a4134…` | Deployment `bdbd0b9a-6cf0-46c5-8606-89401abda406` resumed sequence 2 with identical roster, state, events and Strike receipt. |

Both releases included the private rehearsal wrapper. The application sources differ in Match and Passport behavior. This exercised the compatible starter path. Imported-client assets, incompatible migrations, production traffic, and rollback across namespace lifecycle changes remain outside the result.

## Paired point-in-time recovery

1. At the quiet sequence-2 cut, capture one runtime bookmark for the Match and one for its owner's Passport. Advance the match to its real sequence-19 victory and wait for the alarm to deliver and acknowledge the award.
2. Check the outbox, receipt payload, badge, and XP. Quiesce again. Schedule both stored bookmarks with `onNextSessionRestoreBookmark` and persist **both undo bookmarks** in the separate coordinator before restarting either object. The four raw values remain private to the operator. The public journal contains their SHA-256 fingerprints.
3. The original verifier encountered `private C4 recovery` while reading after the aborts. Independent, outcome-scoped SQL reads showed sequence 2, zero outboxes, zero receipts and player XP 0. A verifier-only deployment using the same B4 application source resumed the read checks with fresh object stubs. It verified the entire saved snapshot, rules replay, roster, empty receipt/outbox, and baseline inventory before allowing another move. No second restore was issued. Verifier Worker version was `5848cdc1-afbe-4f46-9c6d-9cd6137e0c55`.
4. Retry the pre-cut command, replay the 17 post-cut moves, and settle through the real Match alarm and Passport binding. Both before the restore and after replay, Vaultback and Cinderlance each earned 1 XP, unplayed Giltwing earned 0, the player earned 1 XP, and the single badge featured the same Vaultback copy. Final SQL confirmed 19 ordered moves and exactly one matching acknowledged outbox and awarded receipt. [Deployment and recovery evidence](evidence.json)

| Timing in this rehearsal | Observed |
|---|---:|
| Cut to original terminal commit | 7.593 s |
| Cut to restore request | 15.087 s |
| Restore request to full recovered-state verification, including verifier repair | 45.788 s |
| Restore request through replay and verified re-settlement | 60.460 s |

Lost work on the restored branch comprised 17 committed moves, one terminal outcome, and its delivered reward. The operator retained the original actions and replayed them. The timing includes orchestration and verification on two affected objects. It provides neither a service-wide restoration target nor a bound for an unknown population of objects. The undo bookmarks were captured but undo was not executed. [Cloudflare per-object PITR semantics](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api)

## Final inactive state

All ten private Workflow instances had completed before the temporary Workflow and driver Worker were deleted. Readback at 18:29:39.759 UTC found both absent, zero retained Worker cron schedules, and workers.dev and previews disabled. The final coordinator stage cleared both affected game-object alarms, verified null, and reached its terminal state. No further invocation was known to be pending. The isolated rehearsal Worker, namespaces, journal and operator-only undo points were retained. These observations cover the rehearsal resources. They do not enumerate provider-internal queues. [Final control-plane readback](inactive.json)

## Offline verification

From the repository root, run `node --test proof/c4-hosted/evidence.test.mjs` to replay the final SQL move log and check receipts, copy IDs, checkpoints and shutdown evidence. This generates no hosted traffic.

With dependencies installed, `proof/c4-hosted/build.sh EMPTY_DIRECTORY` bundles the private wrapper against the pinned historical backends. The initial old/current bundles used wrapper commit `5bf3e3a4e9810cadbc20dabc18917178ccb627f2`. Their SHA-256 digests were `106ab0c8cd372481b6aff8e8827314a524fb0f2e81d80e8076dca20554f6d3ee` and `2e0b17db32923b908c4cfc1873462e07097f1766db7265559a827405143cba21`. The final old-backend verifier bundle digest was `db364e081f80e70a904fe8054dfd702f3e81fa4b23ff8ebdae7287acb77fc81e`. Building the wrapper does not deploy it.
