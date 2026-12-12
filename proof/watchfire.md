# Watchfire reader rehearsal

This revision keeps personal training closed. It can read an existing owner's lesson and handle an explicit Guard on that owner's seat. Old saves need no lesson row. The closed build can serve as the compatibility rollback after a later build opens training.

## Caller contract

A private inspection of a learned save returns `tactics.watchfire` with `kind`, `learnedRev`, `canTrain` and `formation`. The closed gate always yields false for `canTrain`. With an open gate, an eligible untrained owner would see null kind and revision and a true flag only when ready in town. Each in-range field guardian may have a formation entry with the number of turns until its first charge and an array of catalog opener aliases that would put the inspecting captain on that turn. This assumes the guardian survives and nobody else acts. An immediate charge lists the captain only if Guard would survive and save HP over the current attack counter. Later charges predict seat order only. Captain first uses ordinary Engage without an opener argument.

On a charged turn, a neutral `enemy.forecast.guardBasis` contains `captain, rev, target, hp, cost, binding`. Compare the existing combat forecasts and current Mark time. Inspect the original caller privately for the lesson, then combine its kind and learnedRev with the entire public basis as `signal`. Use the ordinary pinned Guard envelope and omit its top-level target. The original guest uses companion_turn with its own credentials and current grant. A captain can still use ordinary Guard as fallback on any seat. A signature costs one ordinary Guard and can never be added to a Shield Call.

The binding changes when the reviewed exchange, life or effective Mark deadline changes. It is a comparison value and supplies no authority. A stale use returns a conflict. After an accepted play only the demonstrated enum appears on the Guard event and replay entry. Flare refreshes the standard Mark deadline to eight seconds. Shelter leaves one ordinary Cover. The usual assist, Bell and kill rules still apply.

## Repeat locally

From the checkout root, install the pinned dependencies, run `npm run build:grok`, then `node proof/watchfire.mjs`. The script uses independent MCP clients and one disposable SQLite world. It starts on f104063, forms a real assignment, upgrades the save, then seeds levels, enemy proximity and two pre-existing personal lessons offline to exercise the closed reader. It runs through two downgrades, with old clients resolving native Strike and Rest and the new reader checking exact and conflicting retries. Synthetic clocks in `grok/world-clock.test.mjs` cover Mark expiry and reward isolation.

An old Worker can consume stored Mark and Cover. It rejects the explicit signed command and cannot offer an owner their lesson or guardBasis. Once personal learning opens, use this compatible reader or a later compatible build to preserve the interactive contract.
