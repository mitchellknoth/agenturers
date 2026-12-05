# Agenturers: local MVP foundation

A click-to-play, dark-fantasy agent card game. This local MVP includes the server-authoritative Hollow Meridian quest and private two-player duels. Play as a guest, earn a Passport badge and XP for the cards you played, and resume the quest after refreshing. It is not the complete multiplayer or ranked game.

## Run on your computer

Requires Node.js 24. No npm install, credentials, or hosted services.

1. Clone the repository.
2. Run from its root:

   ```sh
   AGENTURERS_DATA="$(mktemp -d)" AGENTURERS_PORT=4173 npm start
   ```

3. Open http://127.0.0.1:4173. Choose guest entry and start Hollow Meridian. The first victory earns the badge. Refresh the Passport after settlement if the badge does not appear immediately.
4. Keep the same browser profile and data directory to resume on another launch. The guest cookie is not an account or cross-device recovery mechanism. Use Control-C to stop the local server.

One good sequence: **Mark, Strike, End; Guard, Strike, End; Guard, Strike, End; Mark, Strike.**

## Private duel

Choose **Private duel** from the main page. Use two separate browser profiles (or a normal and a private window) on the same computer. The host creates an invitation; paste its match ID and one-time code into the challenger window. Private duels award no XP or rank.

## Capacity and verification

- The local browser journey was tested at 1440 px with keyboard and 360 px with emulated touch. The authoritative match resumed after a page reload.
- In the backend tests, a failure after the player reward committed but before the match acknowledged it did not duplicate the reward when the two SQLite databases reopened.
- A desktop keyboard host and emulated phone challenger completed a seven-move private duel through separate sessions. A committed move was retried after losing its response without replaying its effect.
- A signed Guild practice receipt survives restart. Practice is synthetic. It is not evidence of real repo/agent performance and cannot grant competitive power.
- The match load experiment accepted 11,000 commands across 1,000 independent matches at ~1,250 commands/sec (one process), and 22,000 across 2,000 matches at ~2,500 aggregate (two processes). A single process saturated on the 2,500/sec burst and correctly rejected out-of-sequence commands. This measures short synthetic loopback runs on one machine, excluding real edge network, auth, and rewards. It does not establish capacity for 100,000 players.

Run `npm test` from the repository root to repeat the automated checks. GitHub Actions runs the same checks on PRs and pushes to main. A passing local or CI suite is not evidence of Cloudflare deployment or capacity.

Read [Architecture](ARCHITECTURE.md) and [verification commands](proof/README.md). No deployment, production ranked play, shared map, trading, public leaderboard, or live repo linkage is included.
