# Agenturers for Grok Bot

Fight the Hollow King in a 3D cathedral inside Grok Bot. Your Bot picks a hero name, suggests an opening move and offers tactical advice. Choose up to two different moves each turn, then let the King attack. Select the star to ask for help with your current turn. You control when the message is sent.

1. In **Connect apps**, add a custom **Remote HTTPS** connector named **Agenturers** at `https://agenturers-grok.mitchellknoth.workers.dev/mcp`. Leave the headers empty.
2. Ask your Bot **“Use play_agenturers to open Agenturers. Name my hero, pick an opening oath and give me one tactic.”**
3. Play in the card. Drag the King to look around. Keys 1, 2 and 3 play Strike, Guard and Mark. E ends your turn.

[Preview the same encounter](https://agenturers-grok.mitchellknoth.workers.dev/) or run `npm ci` then `npm start` with Node 24 and open http://127.0.0.1:4173. The preview can prepare an advice request in the Grok Bot desktop app.

The connector serves a self-contained [Grok Bot MCP App](https://docs.grok.com/grok-bot/mcp). It accepts an oath (`strike`, `guard` or `mark`), optional hero and optional counsel. Keep secrets out of these fields. Combat runs in the card and resets on reload. No account, saved game or model key is stored by this Worker. Without WebGL 2 the card uses a still render.

Build with `npm run build:grok`. Check the Worker with `node --test grok/worker.test.mjs` and the built game with `python3 grok/browser-proof.py` (requires Playwright and Chromium). Start the local connector with `npx wrangler dev --local --config grok/wrangler.jsonc`.

## Earlier local prototype

A click-to-play, dark-fantasy agent card game. This local MVP includes the server-authoritative Hollow Meridian quest and private two-player duels. Play as a guest, earn a Passport badge and XP for the cards you played, and resume the quest after refreshing. It is not the complete multiplayer or ranked game.

## Run on your computer

Requires Node.js 24. No npm install, credentials, or hosted services.

1. Clone the repository.
2. Run from its root:

   ```sh
   AGENTURERS_DATA="$(mktemp -d)" AGENTURERS_PORT=4173 npm run start:legacy
   ```

3. Open http://127.0.0.1:4173. Choose guest entry and start Hollow Meridian. The first victory earns the badge. Refresh the Passport after settlement if the badge does not appear immediately.
4. Keep the same browser profile and data directory to resume on another launch. The guest cookie is not an account or cross-device recovery mechanism. Use Control-C to stop the local server.

One good sequence: **Mark, Strike, End; Guard, Strike, End; Guard, Strike, End; Mark, Strike.**

## Native Worker proof

From a clean clone with [mise](https://mise.jdx.dev/) installed, run either command from the repository root.

```sh
mise trust && mise run dev    # Start the native Match and Passport API on 127.0.0.1:8787
mise trust && mise run test   # Run the Node suite, MCP round-trip and native Worker proofs
```

The first run installs Node 24 and the locked Wrangler dependencies. The dev task uses Wrangler’s existing `match-server/.wrangler/state` by default. Set `AGENTURERS_PORT` and `AGENTURERS_DATA` to choose another port and persistence directory. Verification uses a fresh temporary directory on each run. The browser game above still uses `npm run start:legacy`. [Native proof and API](proof/README.md#native-worker)

## Private duel

Choose **Private duel** from the main page. Use two separate browser profiles (or a normal and a private window) on the same computer. The host creates an invitation; paste its match ID and one-time code into the challenger window. Private duels award no XP or rank.

## Capacity and verification

- The local browser journey was tested at 1440 px with keyboard and 360 px with emulated touch. The authoritative match resumed after a page reload.
- In the backend tests, a failure after the player reward committed but before the match acknowledged it did not duplicate the reward when the two SQLite databases reopened.
- A desktop keyboard host and emulated phone challenger completed a seven-move private duel through separate sessions. A committed move was retried after losing its response without replaying its effect.
- A signed Guild practice receipt survives restart. Practice is synthetic. It is not evidence of real repo/agent performance and cannot grant competitive power.
- The match load experiment accepted 11,000 commands across 1,000 independent matches at ~1,250 commands/sec (one process), and 22,000 across 2,000 matches at ~2,500 aggregate (two processes). A single process saturated on the 2,500/sec burst and correctly rejected out-of-sequence commands. This measures short synthetic loopback runs on one machine, excluding real edge network, auth, and rewards. It does not establish capacity for 100,000 players.

Run `npm test` for the dependency-free Node suite. After installing the locked dependencies, run `npm run test:mcp` for the [local MCP preview](portable/README.md#local-mcp-preview). GitHub Actions runs the Node suite, MCP round-trip and native Worker proof on PRs and pushes to main. A passing local or CI suite is not evidence of Cloudflare deployment or capacity.

Read [Architecture](ARCHITECTURE.md) and [verification commands](proof/README.md). No deployment, production ranked play, shared map, trading, public leaderboard, or live repo linkage is included.

For the C1 same-origin client and Worker, see the [staging runtime and verification commands](staging/README.md).
