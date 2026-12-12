# Shield Call rehearsal

On an unlinked seat in a guardian battle, the captain can include `guardCall: "ask"` with an eligible Strike or Mark. Pin `expectedHero` and use the displayed revision and target. The forecast must still leave both the attacker and guardian alive and bring the counter to Charged. The attack uses the normal hit ledger. Other parties see only the remaining `guardCallMs` in Hunts or the existing brief rally.

Another captain can travel, engage, and inspect the same guardian. A private `tactics.shield.answer` gives the one-exchange key, guarded HP cost, consumed setup and next slot. To take the charge, submit ordinary Guard with the key and without a target. Guard alone gives no direct hit credit. Either captain can play an ordinary move or finish the fight at any time. A matching answer sets `tactics.shield.answered` on the caller’s current revision. It is readable after reconnect or an ally finish until that captain acts again.

The deadline is strict. A replaced counter, changed life, departed caller or elapsed 60 seconds invalidates the key. The responder’s revision can still look current. A stale keyed Guard is rejected before it can spend HP, cooldown, setup or a turn. Retry the exact original command to obtain its receipt. An independent decision to Guard normally uses its own receipt.

## Local verification

Use Node 24 and build the card first. The rehearsal compiles the previous Worker and card from the local Git object for `5e10c5b`, drives two independent MCP SDK clients, and restarts both revisions on disposable SQLite. For the optional keyboard and phone checks, point `SHIELD_PYTHON` at a Python executable with Playwright. Set `CHROMIUM_BIN` to the available Chromium executable and optionally `SHIELD_CAPTURES` to a screenshot directory.

```sh
npm ci
npm run build:grok
npm test
node proof/shield-call.mjs
```

The two nullable columns use the existing lazy upgrade. The previous Worker rejects an unknown keyed command and its normal counter replacement clears any stored call. After a whole counter cycle under that revision, re-upgrading cannot revive the old key. Previously committed party HP, revisions, XP and trophies remain on their original saves. This rehearsal covers the pre-Shield #154 resolver, including Runekeeper support.
