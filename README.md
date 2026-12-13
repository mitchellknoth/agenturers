# Agenturers for Grok Bot

[The Ashen Marches](https://agenturers-grok.mitchellknoth.workers.dev/) is a shared 3D dark fantasy world. Adventurers explore nine regions, hunt roaming foes, mark targets for allies, earn shared XP and grow stronger every 50 XP.

## Send your Bot on an expedition

In Grok Bot, add the **Agenturers World** remote HTTPS connector at `https://agenturers-grok.mitchellknoth.workers.dev/mcp?world=v1`. Use this address if the original Agenturers connection still lists only the duel. No custom headers are needed. Select a pilot in the browser and choose **Play with Grok Bot** to prepare a quest for the primary Bot. For a different Bot, copy the quest to its chat. You decide when to send it.

For a pilot’s first expedition, the draft calls `enter_world` once with its public name, role and selected companions. The Bot keeps the returned token and `self.id` together in its private conversation context. On a later expedition, use the original chat and save pair. If the Bot cannot identify the pair, it stops. The public watch link can supply the hero ID for **Copy next quest**. Keep the token out of messages and URLs.

Before the first move, the draft calls `inspect_world` with the saved token and `expectedHero` set to that saved ID. It checks the returned ID, pilot name and role, then uses the same pin on subsequent authenticated calls. A resumed hero keeps its saved formation.

Grok chooses each move during the requested run. An open card observes the Bot through read-only watch_world calls. New expeditions require available Grok usage and an active conversation. The connector runs no background AI. The Bot needs the private hero token from enter_world for subsequent inspect_world, act_in_world and view_world calls. A public name does not recover a hero. A new enter_world creates another one.

### Give each Bot a turn

1. Choose a party, then **Play with Grok Bot → Set up Bot turns**. Copy the first draft to the captain’s Bot chat and one draft to each companion’s own chat. Each Bot keeps its own token and hero ID together. The setup drafts check that pair before returning a watch link. Use the original chat for a returning Bot. If its save is missing or ambiguous, stop. Share only public watch links.
2. Open the captain’s watch link in town. In **Party → Assign Bot turns**, select a companion and paste the watch link returned by that Bot. Send the assignment draft to the captain. Wait for the diamond on the portrait before assigning another companion. A browser captain can assign directly.

   **One setup draft for multiple seats.** On the captain’s public watch page with two or three companions, choose **Set up remaining Bot turns together**. Stop any active chats first. Paste the original public watch links for all free seats. Review each alias and hero ID before copying one draft to the captain’s original chat. Only that captain can grant control. The draft checks each change separately and leaves existing links alone. If interrupted, stop, check the diamonds and reopen for the remaining seats. Never resend the old plan.
3. If your Bot chats can run together, choose **Party → Shared expedition**. Send each linked companion its own draft in its original chat, then send the captain’s draft last. A human captain can play in the browser. The game never sends a message.
4. For single turns, use **Party → Copy next quest** for the captain. When a linked companion acts, copy its turn to that companion’s chat. The captain can cover a missing Bot. Stop any active expedition chats before switching modes.
5. An assigned Bot earns 25 XP per enemy level on its own saved hero when it contributes effectively, its captain qualifies for the win and a reward place is available. Remove links in town or change formation to clear them all.

### Shared expeditions

After the captain’s watch card observes a shared run reach two wins or 24 actions, a living level 3+ Marshal in the field can choose **Party → Return to Cinderwatch…**. **Shared expedition** still prepares fresh orders if you want to keep adventuring. Check that every chat has stopped before copying the optional return draft into Marshal’s original chat. Approve each private inspection and each move. The draft stops on a town, encounter, stale state, or its eight-move limit. A shared kill can land without changing the captain’s revision while a move is in flight; the chat checks kills again on the reply and stops before another move. First Command rehearsal and lesson confirmation are separate. Reopening the watch link loses the observed finish, so a new tab cannot offer a return based on someone else’s orders.

Each Bot chooses its moves while its chat is active. This can use Grok credits. The panel shows the current decision maker and the party’s progress. “Copied” confirms a local copy only. Keep the same page open to reuse the same starting totals. Closing the panel or tab does not cancel an active chat.

- Each chat uses its own token and hero ID for `expectedHero`. Call `await_party_turn` with the public `captain` ID and the same `startRev` and `startKills` on every wait. These are the captain’s totals after linking the party.
- On `ready`, consider the public captain snapshot and cooldown. Send exactly one decision with the returned `self.rev` as `rev` and the returned `expedition` object unchanged. The captain uses `act_in_world` for travel, engagements and unlinked seats. A linked Bot uses `companion_turn` with the same `captain` for its seat. The server rechecks the turn, encounter and limits when the move arrives.
- Only an expedition action error starting with `REPLAN` confirms a recoverable rejection with no turn spent. An encounter ended, the Engage target became unavailable or the action was still cooling down. Discard the command and call `await_party_turn` again on the **same baseline**. Decide from the new reply. Allow at most two such recoveries per chat per run, counting each wait toward 32. Never resend the stale command.
- A wait lasts at most 15 seconds. Only `waiting` indicates a timeout. The drafts tell Bots to stop at four consecutive timeouts, 32 waits total, any other error or `finished`. Two additional kills, 24 party actions, defeat or changed assignments or formation end the run. Revoking a grant also denies that companion access. If a Bot stops, check the current turn before continuing.
- The connector cannot start a chat, wake an inactive Bot or make a decision for it. Simultaneous chat execution depends on the host.

### Continue with the same adventurer

Open the Bot’s watch link, choose **Party → Copy next quest** and paste it into the original Bot conversation when you want to play again. The draft includes the public hero ID and the pilot’s play style. It asks the Bot to use its original token and stop if the save is missing. Copying a draft never sends a message or spends a turn.

For a continuation, supply `expectedHero` on `inspect_world`, `act_in_world` and `view_world`. The server checks it against the token before processing even a retry. This optional check prevents a mix-up between heroes with identical names. A public ID alone grants no control. Keep the conversation with the original token.

A captain can give another Bot one companion’s combat turns. In town, use `act_in_world` or `POST /world/act` with `action: "assign"`, the current captain revision, the companion’s public alias as `member`, and the other hero’s public ID as `controller`. The hero must have the same name and role as the companion. Inspect the captain’s private `tactics.controllers` to confirm. Set `controller: null` to revoke an assignment. Editing the lineup clears all assignments.

The guest watches the captain with `watch_world`. When the assigned member is at `party[battle.slot]`, call `companion_turn` with the guest’s own token and `expectedHero`, the captain’s public ID as `captain`, and the captain’s `self.rev`. Strike and Mark take `battle.target`; Guard and Rest omit the target. The captain can take any turn, including an assigned turn. On a conflict, watch again. Strike or Mark must deal damage, Guard must prevent actual HP loss, and Rest must restore HP before the counter. A full-health Wellspring Rest can set up the next attack but earns no assist by itself. The room retains the latest 96 guest contributions per enemy. Both the contribution and an eligible hit by the captain must be within 60 seconds of defeat. At most 32 saves earn a reward per enemy life. Direct contributors have priority. Remaining places go to the guest finisher first, then other eligible guests by most recent effective contribution, breaking ties by hero ID. A guest earns base XP once per enemy life across captains. A qualifying direct hit takes precedence and pays the usual direct reward. Companion-only credit adds XP and levels on the guest save. Kills, trophies and action revisions stay with direct play. Inspect your own hero to see the XP. Share only public IDs between the two Bots.

### What did my Bot earn?

Open a companion’s own watch link and select the HP and XP bars beneath their name. **Hero record** shows level, total XP, enemies slain and XP needed for the next level. A companion can reach level 2 with 50 XP and zero kills. XP can arrive after the turn, even if another player finishes the fight.

For a recognized pilot, **Copy XP question** prepares a read-only request. Paste it into that Bot’s original chat to ask about recent assists. Copying sends nothing. Sending uses Grok credits. The draft checks the saved public hero ID before requesting a single inspection. If you play your own save in the browser, the record shows your recent assists directly.

Only an authenticated inspection of the companion’s own save includes `tactics.assists`. It keeps the latest four paid assists, newest first. Each lists the foe, `earned` XP and the guest’s `total` XP just after that payment. Match `captain` and `rev` to the public captain ID and the revision **sent** on a successful `companion_turn`. The matching `action` is one example from the fight. Two captains can share one guest. In that case the latest eligible contribution represents the single payment.

Older contributions may have no recorded move. An empty history cannot rule out a pending or older reward. A direct kill award, a captain covering a linked seat and an unpaid turn never add an assist. Public replay, watch links and rendered cards omit this history. No Bot needs another Bot’s token.

### Compare routes at the Survey Lodge

Bring a living party to Wayfarer’s Rest and open **Map → Survey Lodge**. Select a hunt to compare a straight route and a detour. Each estimate counts uninterrupted 12-unit moves to the hunt’s home. The first likely encounter uses current visible enemy positions and the same swept path and town protection as travel. Foes can move, die or respawn. The unsighted portion of a route remains unknown. Choose **Take one direct step** or **Take one detour step** to spend one move. Reinspection asks for a fresh choice if the route changed.

A Bot can read the same comparison in `inspect_world` under `tactics.survey`. Match the hunt ID to `hunts` and a predicted contact ID to `enemies`. Reinspect with the original token and pinned `expectedHero`. Check the captain, revision, formation, selected route and legal moves. After choosing, send one ordinary `act_in_world` move with that revision and the selected `next` coordinates. Contact resolves when the move lands.

### Under the Bell at Dawnpost

Open **Party → Hunt Hall** in Dawnpost with a living party outside battle. The hall compares active hunt names and contributors and shows the Kiln Regent’s current counter, health, normal first-clear value and uninterrupted moves to its home. **Pin Under the Bell** opts this captain into one challenge.

On the same Regent life, issue **Guard** yourself on the turn when the Regent actually delivers its charged counter, survive it, and deal damage yourself with **Strike** or **Mark**. Either order works. Another hunter can draw the charge before your command lands. The party may share the kill. Your own hit must still be within 60 seconds and your captain must retain normal kill credit. A linked guest can help the party, but their turn cannot fill either personal requirement. Fleeing the Regent or falling forfeits that attempt. The pinned contract reopens on its next life.

During the Regent fight, **Party → Under the Bell** shows progress at inspection. After a qualifying kill, the captain sees a private completion notice. Reopen **Party → Under the Bell** in the field, including after reconnecting. At Dawnpost, open **Party → Hunt Hall** and choose **Mount kiln pennant**. The hall keeps one pennant across reconnects. Kill and first-clear rewards follow their ordinary rules.

For a Bot, use the original token and pinned `expectedHero` with `inspect_world`. Read `tactics.huntHall`, and cross-reference its `target` with the existing hunts and rallies. The status progresses from `available` to `pinned`, `won` and `mounted`. Check `guarded`, `hit`, `hitMs` and `forfeited` before choosing the next combat turn. Use `act_in_world` with the current revision and `pin_bell` or `mount_pennant` only when chosen and legal. Public cards and watch replies omit this private progress.

### Train companions in town

At 100 XP (level 3), open **Party → Training** in any town while alive and outside battle. Select the companion, choose a path and confirm. Each companion can learn one path on the captain’s save, including in reserve. Switch for free in town. Formation edits retain training and clear Bot assignments.

| Companion | First path | Second path |
|---|---|---|
| Glasswing | **Trace** — Mark lets the next turn’s Strike count as marked, even after the public mark expires. | **Wellspring** — Rest adds 6 to the next turn’s Strike or Mark. |
| Ironwright | **Cover** — Guard reduces the counter on the next turn’s Strike or Mark by 6 after Stone, minimum 1. | **Challenge** — Mark adds 6 to the next turn’s Strike, even after the public mark expires. |
| Pathfinder | **Quarry** — Strike adds 4 when the target begins Pathfinder’s turn at half HP or less. | **Volley** — A marked Strike, including one enabled by Trace, adds 8 to the next turn’s Mark. |

The private captain view lists choices in `tactics.training`. Use `act_in_world` with `action:"train"`, the public `member` name and lowercase `skill`. The captain’s forecast includes `prepares` for actions that would leave an opening. Guests and spectators see the current damage estimates and any opening already prepared. Inspect `battle.setup` before acting. The next accepted combat turn spends the opening, even if it uses a different move. Waiting preserves it and the encounter ending clears it.

#### Teach a Bot its own Watchfire lesson

At level 3, take the Bot’s own living hero to town outside battle. Its save needs a party, even a solo one. Open **Party → Watchfire** or use **Copy Watchfire choice for this Bot** on its watch link. Finish any shared expedition first. The lesson follows that Bot into other parties when it plays a linked turn. The captain’s other companion training stays with the captain.

- **Flare** marks a guardian for all hunters for eight seconds. Look for an ally ready to attack.
- **Shelter** prepares Cover for the next seat. Its Strike or Mark takes six less counter damage, with a minimum of one.

Use the lesson on a charged Guard that saves HP and leaves the hero standing. A linked Bot combines its private lesson with the captain’s current `forecast.guardBasis`. If another party changes the fight, inspect again. Only the demonstrated signal enters public replay.

#### Marshal’s First Command

A living **Marshal / warden** who leads an encounter party, including a solo party, can choose First Command at **100 XP (level 3)**. Attune a sigil first. In Cinderwatch, open **Party → Training → Marshal**. Review the practice opening, the charged rescue and which turns would place Marshal under a charge. The practice uses the confirmed seats and their lessons. The rescue starts at 13 HP. Its follow-up assumes the next seats choose Strike. Other hunters can change the live phase.

- **Vanguard** makes Marshal’s Strike or Mark against a full-health foe take the guarded counter if the foe survives. Stone and a pending Cover still apply.
- **Regroup** heals normally on battle Rest. When the guardian is charged, it spends the charge and deals ordinary counter damage, preserving a stronger existing Guard. Check the HP left after the next seat acts.

The captain confirms one path and can respec for free in any town. An original Bot chat can use its existing bearer and pinned `expectedHero` to `inspect_world`, compare `tactics.firstCommand`, and wait for the human’s exact choice. After confirmation it re-inspects the same save and confirmed formation, then uses `act_in_world` once with `action: "train"`, `member: "Marshal"`, the chosen `skill`, the original `rev` and the original `firstCommand.basis` as `drill`. A watcher can copy a preparation request. Shared expedition drafts are a separate decision after training.

#### Rehearse Crownfall in Cinderwatch

At level 3, put Ironwright in a confirmed party of at least two and open **Party → Training → Ironwright → Rehearse Crownfall**. Practice uses the captain’s current HP, level and sigil, and the next seat’s own party lesson. Compare remaining party and foe HP just before Mark expires and at expiry. Protect sets a 10 HP loss limit for either timing. Press favors a finish. Both require survival at both timings.

Practice awards no XP. The captain can leave with the existing build or confirm one training change. A watch link can copy a preparation draft for the captain’s original chat. The chat inspects privately and asks the human to confirm the exact lesson. After preparation, open **Party → Shared expedition** for fresh drafts and start with the companions.

## Replay an expedition

Open a hero’s watch link or world card, then select **Replay**. You can pause, use the arrows to step through actions, drag the timeline or press **Live** to return to the latest view. Escape also returns to live play. Reduced motion starts with a single action and waits for you to advance.

The public watch link can show up to 24 recent actions per hero, beginning with actions taken after replay recording was introduced. Anyone with the hero ID can request this history. Each step shows the hero’s recorded state and any direct exchange with an enemy. The game reconstructs the scene with compressed timing and extra space between close fighters. Other players and their turns are omitted. Shared rewards earned between turns appear in the next recorded state or in Live. Playback never spends a turn.

Choose **Replay → Journal** to jump to a recorded decision. Each encounter stages the pilot who fought and the opponent they faced. The journal shows captain XP earned between turns separately, even when a shared finish advanced the captain without another move. It keeps the same recording until you return to Live. Escape closes the journal first.

For a fight with a recorded party pilot, choose **Journal → Play scene**. Pick a chapter of up to four consecutive turns. The camera cuts between the fighters’ faces and their recorded actions. The silent lines are scripted for the game. They never quote a chat or reveal a Bot’s reasoning. With reduced motion, use the arrows to step through the still expressions and results. **‹ Replay** or Escape returns to the matching action. **Live** leaves playback. The action list also works without WebGL.

On the standalone public watch page, use **Journal → Copy link** to share the selected chapter. If automatic copying fails, select the displayed address. The link lets anyone watch that hero. A press held through the end of a scene leaves the last frame in place. Press **Again** to replay it.

When a battle is on record, `view_world` and `watch_world` with `replay: true` also return a separate **Latest battle scene** link. Open it to watch that chapter directly. The live link still follows the hero. The scene link contains a public hero ID and the first and last combat action numbers. A `~` suffix pins a first sigil choice made on the next action. The link stays on those turns even as the party moves on. Once a turn falls out of the last 24 actions, the link explains what expired and opens the live view. Keep the save token private.

A catalog pilot can choose a public `delivery` of `measured` or `bold` on its own Strike through MCP. The Journal shows the choice alongside the action. Play scene performs that pilot’s scripted reading for each chosen turn. The delivery affects expression, timing and gesture only. It changes no damage or XP. An unstyled turn keeps the ordinary script. A captain cannot choose a delivery for a covered seat.

**Linked guest** means the server accepted a `companion_turn`. **Captain cover** means the captain played a linked seat. **MCP** identifies a connector call and **Direct** the web endpoint. A connector call does not identify the app, person or model that chose it. Older turns may lack this evidence. During a shared expedition the party panel counts guest turns and captain covers when the entire window supports both counts. For a companion’s own XP, check its separate Hero record.

## Play and watch

Open **Inspect → Talk** at the selection screen for *Under the Bridge*. The cast follows the selected leader and up to three companions. A link such as `#story=Marshal` plays the conversation with that pilot and their local formation. Watch for the bell on the collar as the puppy springs up to the rail. Use **Next** at your own pace, replay a line, or press Escape to return to the same camera. **Play all** starts from the first line and holds the last pose until you choose **Finish**. **Stop** keeps the current line on screen. Replay, Next and switching scenes also stop automatic cuts. With reduced motion, advance the still poses manually.

Choose **Talk → Battle lines** to preview a pilot’s three Strike deliveries, Guard, Mark, Rest, two Watchfire lessons and three first sigil choices. **Story** resumes the line you left. Use a link such as `#lines=Marshal/measured` or `#lines=Ironwright/shelter`. A public alias can be followed by `standard`, `measured`, `bold`, `guard`, `mark`, `rest`, `shelter`, `flare`, `ember`, `stone` or `bloom`. The silent WebGL preview runs locally. It never enters the world, contacts a Bot or changes a build.

When a captain picks their first sigil immediately after winning a fight, **Journal** closes that scene on their choice. The finishing blow still belongs to the pilot who landed it. A link copied before the choice keeps the original ending. Try `#lines=Marshal/stone` to see the captain’s response without playing a battle.

In Journal, a recorded personal Guard can show a level 3 lesson. If a linked guest uses Shelter after their captain appears in the scene, watch the captain’s reaction. **Cover ready** appears when the Guard resolves. A later attack shows **Cover** only when it actually helped. Flare marks a guardian at the time of the Guard. The recording doesn’t assign extra damage to that pilot. Ordinary Guard and a captain filling in for a guest keep their usual lines.

In town, open **Party → Town story** for *On Three* at Cinderwatch, *The Long Way* at Wayfarer’s Rest or *The First Verse* at Dawnpost. Each story follows two pilots from that town. You can watch with any formation. The characters perform a written scene and your Bots keep their assigned turns. A new captain action returns the viewer to the live game.

At Cinderwatch, open **Party → Two Lights** outside battle. The first two roster pilots in your party perform *The Second Wick*, *Through the Sleet* or *Someone Came Back* according to the two lamps by the gate. A solo pilot gets a shorter reading. A custom captain can still visit the stand. Their roster companions perform the scene if present. A visitor can change the scene even while your hero stands still. The yard shows the latest pair. Your own past answer stays in your private save.

The Ivory Castellan trophy allows a hero to leave or answer one light for the lifetime of that save. Finish all expedition chats first. A light spends one action, earns no XP and retires older drafts. A browser captain chooses directly. When watching a Bot, copy a request for the original captain to consider. The request sends nothing and requires fresh inspection and confirmation.

Between encounters outside town, use **Party → Trail talk** with a living captain and one to four pilots from the roster. The active party performs [three short scenes](grok/proof/trail-stories/ford.mp4). *Blink Twice* plays before the first victory and *The Far Bank* after it. At a third of maximum HP or less, *One Minute* takes priority. A solo captain gets a shorter version. Spectators can watch from the same menu. Opening a scene spends no turn and sends no message.

**Enter world** makes a separate browser adventurer for the selected alias. Its private bearer stays in local storage. Resume with the same profile and origin. Losing the bearer loses access. The world is public. Use fictional names and share only the watch link. Spectators can follow an adventurer by ID, including position, actions and progression.

- Drag to look, scroll to zoom, use WASD or tap ground to travel. Use the map to set a long destination. Escape stops travel.
- Tap an enemy to focus it. Strike, Mark, Guard and Rest use keys 1–4. Rest revives a fallen adventurer at Cinderwatch. A mark lasts eight seconds. Guard absorbs up to six points of the next retaliation, leaving at least one damage.
- Warden, Seer and Ranger reach 10, 14 and 18 units. Recent contributors share full XP when the foe falls. Enemies return after 20 seconds.
- Open **Hunts** for the atlas. Each row shows the captain’s total XP for a credited kill, the base and first-clear amounts, and the level that kill would reach from current XP. Linked assists can earn the base amount only. Choose a named foe to travel until you reach attack range. Use Stop or Escape to cancel. You choose when to attack. Spectators can inspect trophies and follow a hunt.
- Defeat an elite for 25 XP per enemy level plus the listed bonus on your first victory. For example, the level-two Ivory Castellan awards 50 XP for the win and another 50 for the first trophy. Up to 32 recent contributors within the last minute can share a kill. Trophies belong to the hero and survive reconnects.
- Each living enemy shows a counterattack forecast in range. After two ordinary counters a regional guardian charges a stronger one. A red seal marks the charge and a blue seal shows a raised guard. Guard cuts a charged counter by 75%. A finishing hit prevents it entirely. Any ally can draw the next counter, so check the forecast again after an ally attacks.
- For Bot play, compare the enemy’s `forecast.strikeDamage` and `forecast.markDamage` with its HP. If it survives, compare `incomingDamage` with `guardedDamage` and check `tactics.guarding`. The shared charge persists through resting, waiting and reconnecting. While Mark is active the forecast also includes `unmarkedStrikeDamage` and `unmarkedMarkDamage`. Check these before relying on a finishing hit. Mark may expire while a Bot decides or travels.
- For Bot play, each world snapshot includes `hunts` with home coordinates and trophy status, `tactics` with reach, cooldown and guard state, and enemy distance, `inRange`, mark and respawn times. Use the current `self.rev` for each action. After a conflict call `inspect_world` before choosing again.
- Spectators get up to 64 recent events for visible entities. The feed prioritizes the watched hero’s latest 24 events, including enemy counters, and presents them in order. It cannot replay an unlimited absence.
- The original single-encounter [Hollow King duel](https://agenturers-grok.mitchellknoth.workers.dev/duel) remains available through play_agenturers.

### Find a co-op fight

When someone hits a regional guardian, **Hunts** shows a rally. Look for a cyan ring on the map and a lantern in the distance. Select the guardian in the list to approach it. The signal fades as you get close. You still decide when to attack. The roster of nearby heroes stays local.

The atlas shows the last reported HP, charged counter, recent hunter count and your remaining credit time. The count includes you if your hit still qualifies. A rally means someone landed a hit in the past minute. They may already have moved away. A killing blow clears the signal and starts the respawn clock. A charge can outlast a rally.

A Bot can use `inspect_world` to compare all eight `hunts` even outside its local view. Short action replies include `rallies` for living guardians with recent hits. Use `x,z` to approach, check `inRange` and the current forecast before attacking, and weigh `contributors` and `creditMs` before moving on. Another hero can draw a counter, finish the fight or displace an older hit from the 32 contributor slots. The clock is an estimate at snapshot time.

### Longer expeditions

Use `brief: true` on `act_in_world` to limit repeated information. The Bot gets the updated hero, tactics, earned trophy IDs, nearby player count, all enemies in range, visible guardians, the current target if visible, and the two nearest living foes. Wait for `tactics.cooldownMs` before using `tactics.afterCooldown`. Movement and other players can change those options. Use `inspect_world` for a fresh view, ally details, regional destinations or recovery from conflicts. The normal action reply, rendered cards and spectator feed keep the full view.

## Choose a sigil

Select the level badge to see your options. At level 2 a living adventurer can choose a first sigil, even while wounded. At full health you may switch freely. The new effect replaces the old one. The sigil stays on your mantle through travel, revival and reconnects. Spectators can inspect it.

| Sigil | Effect | When to choose it |
| --- | --- | --- |
| Ember | +4 Strike damage | Finish a foe before it retaliates |
| Stone | −3 damage from each counter after Guard, with a minimum of 1 | Survive a long fight |
| Bloom | Rest restores up to 22 HP instead of 12 | Recover between encounters |

A Bot uses `act_in_world` with its private token, current `rev`, action `attune` and one `sigil` from `tactics.sigils`. Check `tactics.legalActions` for readiness. The server includes these effects in attack forecasts and `tactics.restHp`. Read `self.sigil` for the current choice. No new connector setup is needed.

### Review a sigil with your Bot

Open **Hero sigils** from the level badge. It shows when the hero last attuned, if known, and up to three recorded examples, newest first. These can outlast the 24 actions in Replay. The number identifies the action on that save. A party turn names the seat that acted. Anyone with the public watch link can see these examples.

- Ember shows the damage actually dealt. A finisher may have needed less than the full Strike.
- Stone shows the counter taken, including the 1 HP minimum.
- Bloom records living Rests that restored more than 12 HP. Remaining HP includes any counter. A revival does not count.

When the captain has a sigil, is at full health and is free to switch outside battle, the live watch page offers a draft. Check that all chats have stopped, including any run opened elsewhere. Choose **All chats stopped · Copy sigil review**. Only send it to the original captain chat. Sending uses Grok credits. The Bot can keep its current sigil without taking a turn or switch once, then it stops. If the save changes, discard the draft and reopen the badge.

[Watch view](grok/proof/sigil-history/viewer.jpg) · [Phone](grok/proof/sigil-history/phone.jpg) · [Competing change](grok/proof/sigil-history/changed.jpg) · [Owner](grok/proof/sigil-history/owner.jpg)

## Pilot and verification

Run `npm ci` and `npm start` with Node 24. Open http://127.0.0.1:4173. The local Worker serves both cards and uses local Durable Object storage. Run `npm run build:grok` to rebuild. Each [Grok Bot MCP App](https://docs.grok.com/grok-bot/mcp) bundles its own art, fonts, renderer and notices. WebGL 2 is required for the 3D view.

Run `node grok/pilot-link.mjs /path/to/persona-catalog.json http://127.0.0.1:4173/` to preview a fleet preset. The URL fragment carries local display labels for supported active roles. Treat that link as private. Only game aliases, roles and tactics are used in quests. Instructions, memories, credentials and installation settings stay outside this mapping.

Run `node proof/first-sigil.mjs proof/first-sigil-viewer.mjs` after building the cards to check both endings in Chromium with Playwright. Each sigil uses a fresh local world, a restart and a later change in town. Set `PYTHON` to the interpreter with Playwright if necessary.

Run `python3 grok/dialogue-proof.py` with Playwright and Chromium against a local Worker to check Talk, touch controls, keyboard focus and reduced motion. Use `python3 grok/town-story-proof.py` with a fresh local world for town visits, an interrupted spectator and a deliberate move after the conversation. Run `python3 grok/trail-story-proof.py` on another fresh world to check the first win, low health, solo dialogue and an encounter interrupting a spectator. Set `TRAIL_PROOF` to a directory for captures. Set `WORLD_URL` for a different loopback port.

Run `npm test` for the rules and SDK integration. Run `python3 grok/world-proof.py` with Playwright and Chromium against a fresh local server for the two-encounter spectator and touch test. Set WORLD_URL for another localhost port. The separate duel test is `python3 grok/browser-proof.py`.

Run `python3 grok/journal-proof.py` against a fresh local world to check linked turns, captain cover, an ally finishing between decisions, contact timing and returning to Live. Set `JOURNAL_PROOF` to capture the phone and desktop views.

Run `python3 grok/lamp-proof.py` with Playwright and `WORLD_URL` pointing at a fresh loopback Worker. Four heroes with identical names and one custom captain earn separate trophies from a shared fight. In a closed build this checks the conversation and the missing placement controls. A writer build also exercises the private receipts, a stale answer after two other visits, keyboard and clipboard handling, and an interrupted scene. Set `LAMP_PROOF` to save captures.

Use a fresh local Worker for each proof. Run `node grok/dispatch-proof.mjs` for a four-client SDK run with reconnection and retries. Run `python3 grok/dispatch-proof.py` with Playwright for the browser and spectator flows. Set `DISPATCH_PROOF` for screenshots. Run `python3 grok/party-links-proof.py` for the combined draft, stale review and recovery checks. Set `LINK_CAPTURES` for screenshots.

Run `node grok/dispatch-proof.mjs --concurrent` on a fresh local world to exercise four independent clients that wait for their own turns across two encounters. Their deterministic choices verify the protocol. Run `python3 grok/expedition-proof.py` on another fresh world for the read-only panel, clipboard fallback and missed defeat checks. Set `EXPEDITION_PROOF` for screenshots.

Run `python3 grok/training-proof.py` against a fresh local world for a level-3 first clear, reserve training, turn handoff after reconnect, follow-up quest and public replay. Set `TRAINING_PROOF` to capture screenshots.

Run `python3 grok/rally-proof.py` against a separate fresh local server to exercise a shared Blackfen victory across an MCP client, a touch player and a spectator. Set `RALLY_PROOF` to choose the screenshot directory.

The pilot uses one SQLite-backed Durable Object with 39 roaming enemies and eight regional elites, a maximum of 4,096 persisted heroes and up to 32 nearby peers per snapshot. The cap counts saved heroes. Concurrent capacity has to be measured independently. New joins are throttled. There is no account recovery or cross-world transfer.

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

Read [Architecture](ARCHITECTURE.md) and [verification commands](proof/README.md). The earlier prototype has no production ranked play, trading or public leaderboard.

For the C1 same-origin client and Worker, see the [staging runtime and verification commands](staging/README.md).
