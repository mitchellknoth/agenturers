# Watchfire lessons

A living catalog pilot in party mode can learn one personal lesson in any town at level 3 (100 XP). In Party, select Watchfire. A spectator can copy a decision for the original Bot chat without seeing its lesson. There is no new bearer, new tool or new XP pool. Changing the lesson ends previous expedition drafts for that captain. The lesson travels with its owner when acting as a linked companion.

Keep R30 (`18488db2cd22be92123e72fae4b6f5d4743c4e5c`) or a later compatible reader as the rollback version. R30 disables new learning, preserves private lessons and supports signed Guard actions and exact retries. The earlier f104063 build is only for the historical compatibility test.

## Caller contract

A private inspection of a learned save returns `tactics.watchfire` with `kind`, `learnedRev`, `canTrain` and `formation`. An eligible untrained owner sees null kind and revision and a true flag only when ready in town. Inspect privately, wait through cooldown, and pin the original token and expectedHero. To learn or switch, send one `act_in_world` with current rev, `action=train` and `watchfire=flare` or `watchfire=shelter`. Omit member, skill, drill and expedition. A public training event contains no lesson or recipient. Once a signal is demonstrated, its name is public. Each in-range field guardian may have a formation entry with the number of turns until its first charge and an array of catalog opener aliases that would put the inspecting captain on that turn. This assumes the guardian survives and nobody else acts. An immediate charge lists the captain only if Guard would survive and save HP over the current attack counter. Later charges predict seat order only. Captain first uses ordinary Engage without an opener argument.

On a charged turn, a neutral `enemy.forecast.guardBasis` contains `captain, rev, target, hp, cost, binding`. Compare the existing combat forecasts and current Mark time. Inspect the original caller privately for the lesson, then combine its kind and learnedRev with the entire public basis as `signal`. Use the ordinary pinned Guard envelope and omit its top-level target. The original guest uses companion_turn with its own credentials and current grant. A captain can still use ordinary Guard as fallback on any seat. A signature costs one ordinary Guard and can never be added to a Shield Call.

The binding changes when the reviewed exchange, life or effective Mark deadline changes. It is a comparison value and supplies no authority. A stale use returns a conflict. After an accepted play only the demonstrated enum appears on the Guard event and replay entry. Flare refreshes the standard Mark deadline to eight seconds. Shelter leaves one ordinary Cover. The usual assist, Bell and kill rules still apply.

## Repeat locally

Install the pinned dependencies in the checkout root and run `npm run build:grok`.

- Run `node proof/watchfire-lessons.mjs` with the R30 commit in the local history. Four independent SDK clients start at level one. They share one Ivory Castellan win, return to Cinderwatch and train through the API. The harness rolls back to R30, links three guests, accepts a Pathfinder Flare, upgrades mid-battle and retries that exact turn. The first three signals on the Mire Lantern are Flare on turn 3, Shelter on turn 6 and Shelter on turn 9. Expected final XP is 240 for Marshal and 175 for each guest. The script uses real local time and no database edits.
- For the browser, start a fresh loopback Worker with `npm start` and run `uv run --with playwright python grok/watchfire-proof.py` with a Playwright-compatible Chromium. Set `CHROMIUM_BIN` and `WATCHFIRE_PROOF` for a custom executable and capture directory. The single-use world includes a second hunter who takes the charge and restores the original price. A stale click spends nothing. A fresh Flare costs 6 HP.
- Set `WATCHFIRE_VIEW` to a capture directory for `node proof/watchfire-lessons.mjs` to include the packaged spectator. This variant upgrades **before** the second fight to keep a stable URL. A delayed poll covers four turns, followed by two historical Guards. Select `WATCHFIRE_PHONE=1` for 390×844, `WATCHFIRE_REDUCED=1` for reduced motion or `WATCHFIRE_VIDEO=1` for 186 frames at 32 ms intervals. Playback uses a controlled browser clock. The four SDK clients and Worker use real local time.
- The scripts exercise disposable SDK clients and browser saves. They do not send quests to an external Bot.

## Historical reader check

Run `node proof/watchfire.mjs` with f104063 in the local Git history. The script uses independent MCP clients and one disposable SQLite world. It starts on f104063, forms a real assignment, upgrades the save, then seeds levels, enemy proximity and two pre-existing personal lessons offline to exercise the reader. It runs through two downgrades, with old clients resolving native Strike and Rest and the new reader checking exact and conflicting retries. Synthetic clocks in `grok/world-clock.test.mjs` cover Mark expiry and reward isolation.

An old Worker can consume stored Mark and Cover. It rejects the explicit signed command and cannot offer an owner their lesson or guardBasis. For new learning, R30 is the earliest compatible rollback.
