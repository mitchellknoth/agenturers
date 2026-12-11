# C4 local rollback and restore rehearsal

Run this from a full checkout with Git, tar and the repository's Node 24 toolchain.

```sh
mise trust
mise run deps
mise exec -- npm run test:restore
```

The command boots Wrangler/workerd on loopback with fresh SQLite Durable Objects and two synthetic guests. It creates all state and both historical source trees in private temporary directories and removes them on exit. The only Git inputs outside the checkout are the two pinned commits below. CI fetches history to make them available. [Executable rehearsal](native-restore.mjs)

## What the operator can reproduce locally

| Step | Evidence required to proceed |
| --- | --- |
| Start a match under B4 (`44a07b4`), play Guard, and switch to the first pinned-card release (`f77a825`) using the same persistence directory. | The old match retains its three owned copy IDs and `hollow-meridian-v1` rules. Retry returns the original sequence-1 receipt. A new Strike advances its sequence to 2. |
| Start a second guest's imported Defense match under the first pinned-card release. Upgrade to the checked-out Worker, play its second move, then roll back to the earlier pinned-card Worker without rewinding data. | Restarting at each application revision preserves the full pinned card, board, events and sequence. A retry of each pre-switch command recovers its original receipt. The imported match remains playable and reaches victory under the rollback target. |
| Verify the winner and switch back to B4 to resume the original starter match. | One acknowledged outcome has one awarded receipt. The featured copy is the imported Defense copy. Only it and the played Cinderlance earn XP. The starter match resumes from sequence 2. B4 returns 404 on card approval and omits the imported pin from match reads. An operator supporting imported-card clients must choose a compatible rollback target. |
| Play End turn on the starter match, stop workerd, then copy the **entire** local persistence directory to a new checkpoint. | The checkpoint contains both namespaces at one quiet cut. The starter is active at sequence 3 and the imported win is settled. The copy includes SQLite sidecar files and runtime metadata. |
| Restart the current Worker on the original volume and finish the starter's loss. Stop it. Copy the checkpoint into a **different empty directory** and open that directory with the current Worker. | The restored starter returns to sequence 3 with its old roster. Its later loss receipt and outbox are absent. The imported victory still has its exact card, board, receipt, badge and XP. This divergence distinguishes a restore from a simple restart. |
| Retry the remaining recorded moves on the restored branch. | The same loss, sequence and replayed state return. It produces one unawarded receipt and zero XP. The winner still has exactly one credit. Another guest's read and mutation attempts return 403. No settlement remains pending. |

The proof evaluates the old match's move log with the historical and current reducers. The imported match includes its immutable recipe revision, combat revision, rules version and copy ID. The starter match crosses a real Worker code change between B4 and C1. The imported match crosses application revisions that serve identical backend code, so that sequence exercises restart compatibility. Rollback between distinct imported-card-capable backends, a rules change, and a destructive schema migration each need a compatible target and their own rehearsal.

## Inspect a local checkpoint

For operator inspection, stop the local server that owns the state directory and retain the original directory. Copy the whole directory to a fresh path. Start the chosen checkout's local Worker with the same script name and bindings and the copy as its Wrangler `--persist-to` directory. To roll back application code alone, stop the Worker and restart the previous checkout on the **same** directory. The rehearsal automates both paths and never accepts a live state path.

For an existing local proof directory and known outcome, run the read-only report from the repository root:

```sh
mise exec -- node proof/settlement-report.mjs "$LOCAL_MATCH_STATE" "match-$MATCH_ID"
```

That report targets `agenturers-match-local`. Check the Match outbox, Passport receipt, player badge, featured copy and XP of **every** owned copy. Verify the owner and pinned roster for the specific match. A single receipt count cannot establish that the correct copies earned XP.

| Observation at the cut | Operator interpretation |
| --- | --- |
| Active match, no terminal outbox and no receipt | Replay to its saved sequence and verify the pinned rules and copies. |
| Terminal outbox pending, receipt absent | Delivery can still be pending. Observe the alarm and outbox until settlement finishes. |
| Outbox pending, matching receipt already present | The credit may have committed before acknowledgment. Redelivery must reuse the same outcome ID and converge to one credit. |
| Outbox acknowledged, exactly one matching receipt | Check the payload's played copy IDs, award bit, badge and copy XP. A loss should preserve inventory and award zero. |
| Receipt without a terminal outbox, acknowledged outcome without its receipt, or conflicting owner/payload/XP | Keep the restored copy isolated and inspect the cut. Preserve both originals. The rehearsal demonstrates this by combining pre-loss Match data with post-loss Passport data and observing an orphan receipt. |

The C3 operator audit can inspect outbox and receipt rows for a manifest of known outcomes. Its current summary covers delivery and award bits. The C4 proof also verifies replay, ownership and progression. [C3 audit](c3-audit.mjs)

## Hosted operator considerations

The [disposable hosted rehearsal](c4-hosted/README.md) exercised the compatible starter rollback, a paired Match/Passport restore, and post-restore reconciliation. The considerations below still apply when designing a broader release procedure.

1. **Application rollback.** Identify an actual compatible deployed version and its bindings. Wrangler's rollback command takes a Worker version ID. Cloudflare leaves attached data in place and restricts rollback across Durable Object class lifecycle changes. Rehearse active clients and their asset versions during propagation, including a guest retrying a move. [Cloudflare Worker rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
2. **Consistent recovery point.** Identify all affected Match and Passport objects, determine how to quiesce new commands, settlement and alarms, and capture each object's bookmark plus a manifest of guest/match ownership, sequence and expected outcomes. Independent per-object timestamps do not establish an atomic cross-object cut. Keep an undo point for every affected object.
3. **Restore capability and permissions.** Cloudflare documents per-object SQLite point-in-time recovery within 30 days. The runtime can schedule a bookmark for the next object session and restart the object. Local workerd lacks the hosted change log. This repository exposes no guest or operator route for those operations. Establish an authorized operator workflow and verify access, retention, undo and alarm behavior in an isolated hosted rehearsal. A per-object database export is useful for inspection. [Cloudflare SQLite recovery and export](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api)
4. **Post-restore reconciliation.** Before admitting writes, check both sides of every affected outcome, restored sequences, exact-copy XP, eligibility and retry identity. Validate old and new clients against the restored deployment. Measure the actual recovery time and lost-work window, and identify who can pause admission, monitor reconciliation and reopen service.

This local rehearsal and the separate hosted result cover specific synthetic encounters. Admission decisions and the C4 release verdict remain open. [Delivery spec](https://github.com/mitchellknoth/agenturers/issues/11)
