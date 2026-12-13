# Two Lights at Cinderwatch

The compatible reader has `keepLightOpen = false` in `grok/keep-light.mjs`. It reads existing results, ends stale windows and accepts retained exact receipts. Deploy this reader before any writer. A separate build can change only that constant to `true` to open placement. After the first placement, roll back only to a reader that enforces `light_changed`. Earlier code ignores the additive table and cannot retire old runs. No namespace changes or background work are required.

## Integrating a decision

- Full live observations include `keepLight: {state, generation}`. State is `empty`, `waiting` or `paired`. Compare the literal `initial` or UUID v4 as an opaque string. Every placement changes it. Keep the live field through the spectator allowlist, accept fresh equal-revision observations and omit it from historical scenes. A visible light establishes neither presence nor a specific person's identity.
- Only authenticated inspection returns `tactics.keepLight: {result, offer}`. Result is null before participation, `waiting` after leaving, `received` after a reply or `answered` for the responder. The latter two persist. A non-null offer requires an open gate, a living ready party owner in Cinderwatch outside battle, a personal e-39 trophy and no earlier contribution.
- After all chats have stopped and the player confirms, recheck the original hero, revision, choice and generation. Send one `keep_light` action with that revision and `light` equal to the exact offer `{choice: "leave" | "answer", generation}`. Use the original bearer and pin `expectedHero` or the browser's `x-expected-hero`. Never substitute a newer choice. No expedition or companion command. Reinspect after a lost response. Exact retries within the ordinary 16-receipt window return current state.
- The writer spends one revision and ordinary cooldown. No XP, public event or replay entry. A gap in a complete replay requires checking the owner before continuing, without attributing a turn. Pairing updates the opener's result at the same revision. The server does not know whether chats have stopped.

## Local proof

Run from the repository root with Node 24 and dependencies installed. Only the optional pre-reader comparison requires Git history.

```sh
WRANGLER_SEND_METRICS=false KEEP_LIGHT_LEGACY=decee41 KEEP_LIGHT_PARTY=1 node --test grok/keep-light.test.mjs
```

The test switches only temporary source copies. It reuses a disposable native SQLite database for veteran fixtures, both gate settings and a legacy reader with an intervening ordinary write. It simulates expired presence by aging those fixture rows. A separate fresh loopback world uses four synthetic SDK clients to earn the trophy and assists in play. No live saves or external Bot chats participate.
