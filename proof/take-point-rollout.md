# Take Point release and rollback

Keep the character release (R23, `fe37d1a`) separate. First publish and verify the compatibility build under its own release authorization. Record its deployed Worker version and matching assets as the rollback target before enabling companion openings. Both stages use the existing WORLD binding and migration tag.

The compatibility build adds nullable event attribution and a zero-default opening slot to each room’s SQLite tables. It reads existing fights, preserves old command receipts, and permits assigned companions to play their actual seats. New Engage and road encounters start with the captain. An explicit opener is accepted only as an exact retained retry with the captain’s identity pin. A fresh choice fails without consuming a revision. The browser and quest drafts offer ordinary Engage.

Enable the choice only with the second build. To withdraw it, roll both the Worker and the assets back to the recorded compatibility release. Existing nonzero openings run to completion and their exact retained retries remain valid. Rolling forward again preserves receipts and grants. Another hunter’s kill can leave a nonzero slot on an obsolete enemy life; both builds ignore that battle and set a fresh slot on every start.

**After an opener has been used, exclude R23 and earlier versions from rollback.** They read the turn without its offset and can authorize the wrong guest. They can also leave a stale offset on their own ordinary Engage. SQLite integrity and a count of currently visible battles cannot establish gameplay compatibility.

Rehearse from the repository root with three local Git refs and installed project dependencies:

```sh
WRANGLER_SEND_METRICS=false node proof/take-point-rollout.mjs fe37d1a codex/take-point-compat codex/take-point
```

The proof extracts each Worker into temporary storage and restarts local workerd over one SQLite save. It exercises the original build, compatibility, enablement, rollback and re-enablement in order, including an ally finish, earned guest XP, stale-life reads, and the next ordinary Engage.
