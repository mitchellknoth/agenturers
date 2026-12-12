# Take Point release and rollback

The local rehearsal used `fe37d1a` as its simulated pre-Take Point baseline. R23 is a separate character release planned to include #141 and #142, with #143 pending selection. Record the actual R23 source commit and active Worker version at release. After R23, publish and verify the compatibility build under its own release authorization. Record its deployed Worker version and matching assets as the rollback target before enabling companion openings. Both stages use the existing WORLD binding and migration tag.

The compatibility build adds nullable event attribution and a zero-default opening slot to each room’s SQLite tables. It reads existing fights, preserves old command receipts, and permits assigned companions to play their actual seats. New Engage and road encounters start with the captain. An explicit opener is accepted only as an exact retained retry with the captain’s identity pin. A fresh choice fails without consuming a revision. The browser and quest drafts offer ordinary Engage.

Enable the choice only with the second build. To withdraw it, roll both the Worker and the assets back to the recorded compatibility release. Existing nonzero openings run to completion and their exact retained retries remain valid. Rolling forward again preserves receipts and grants. Another hunter’s kill can leave a nonzero slot on an obsolete enemy life; both builds ignore that battle and set a fresh slot on every start.

**After an opener has been used, exclude R23 and earlier versions from rollback.** They read the turn without its offset and can authorize the wrong guest. They can also leave a stale offset on their own ordinary Engage. SQLite integrity and a count of currently visible battles cannot establish gameplay compatibility.

Reproduce the completed loopback rehearsal from the repository root with these tested commits available locally and project dependencies installed.

```sh
WRANGLER_SEND_METRICS=false node proof/take-point-rollout.mjs \
  fe37d1aeef66bac645382d6cc0403324be206422 \
  4bda403c24865873c902999316992229d2855855 \
  bc88938a67488faf7bbd2cc6662b1cdff24c9564
```

The proof extracts each Worker into temporary storage and restarts local workerd over one SQLite save. It exercises the original build, compatibility, enablement, rollback and re-enablement in order, including an ally finish, earned guest XP, stale-life reads, and the next ordinary Engage.
