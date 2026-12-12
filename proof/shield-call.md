# Shield Call rehearsal

On an unlinked seat in a guardian battle, the captain can include `guardCall: "ask"` with an eligible Strike or Mark. Copy the chosen action’s `tactics.shield.quotes[action]` into `shieldQuote` to approve its damage and HP cost. Pin `expectedHero` and use the displayed revision and target. The forecast must still leave both the attacker and guardian alive and bring the counter to Charged. The attack uses the normal hit ledger. Other parties see only the remaining `guardCallMs` in Hunts or the existing brief rally.

Another captain can travel, engage, and inspect the same guardian. A private `tactics.shield.answer` gives the one-exchange key, guarded HP cost, consumed setup and next slot. To take the charge, submit ordinary Guard with the key and `shieldQuote: {damage: 0, cost: answer.cost}`, omitting the target. Guard alone gives no direct hit credit. Either captain can play an ordinary move or finish the fight at any time. A matching answer sets `tactics.shield.answered` on the caller’s current revision. It is readable after reconnect or an ally finish until that captain acts again.

The deadline is strict. A replaced counter, changed life, departed caller or elapsed 60 seconds invalidates the key. The responder’s revision can still look current. A stale keyed Guard is rejected before it can spend HP, cooldown, setup or a turn. A changed damage or HP cost requires fresh review, even when the captain revision and counter phase still match. Retry the exact original command to obtain its receipt. An independent decision to Guard normally uses its own receipt.

## Local verification

Use Node 24 and build the card first. The rehearsal compiles the previous Worker and card from the local Git object for `5e10c5b`, drives two independent MCP SDK clients, and restarts both revisions on disposable SQLite. For the optional keyboard and phone checks, point `SHIELD_PYTHON` at a Python executable with Playwright. Set `CHROMIUM_BIN` to the available Chromium executable and optionally `SHIELD_CAPTURES` to a screenshot directory.

```sh
npm ci
npm run build:grok
npm test
node proof/shield-call.mjs
```

The two nullable columns use the existing lazy upgrade. The previous Worker rejects an unknown keyed command and its normal counter replacement clears any stored call. After a whole counter cycle under that revision, re-upgrading cannot revive the old key. Previously committed party HP, revisions, XP and trophies remain on their original saves. This rehearsal covers the pre-Shield #154 resolver, including Runekeeper support.

The Vanguard regression exercises three intervening strikes at caller revision 7. The reviewed Strike costs 6 HP before the other captain acts and 12 HP afterward. The stale quote receives HTTP 409 and leaves Marshal at 90 HP and revision 7. Inspecting again and approving the 12 HP exchange commits once. Both asks and answers bind damage and cost in the receipt.

The keyboard rehearsal checks the acting pilot fits on the turn line and the Shield Call hint fits beneath it. [320 px caller HUD](../grok/proof/shield-call/hud-320.jpg) · [390 px responder HUD](../grok/proof/shield-call/answer-hud-390.jpg)

In a live captain battle, **Review Shield Call** or **Review Guard request** opens the same priced dialog as Party. Clicking, tapping, or pressing Space or Enter opens review with focus on Close. Only a separate confirmation can send the quoted command. Dismissing review returns focus to the HUD launcher while it exists. If it has disappeared during the exchange, focus returns to Party for the same captain. Spectator and replay views omit the shortcut.

The local browser proof opens and dismisses the caller review, confirms the original quote through Party, and taps the responder shortcut at 320×568, 390×844 and 568×320. It checks the actions and Flee are reachable and that a competing answer invalidates the open review.
