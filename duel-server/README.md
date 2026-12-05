# Private unranked duels

Local Node 24 integration. Import `privateDuels(env, open, now?)` from `duel.mjs`. Supply the existing Passport namespace as env.PASSPORTS. The factory verifies the guest credential on every call. Its synchronous open(id,create) adapter returns a Duel constructed with one native SQLite DatabaseSync per match. An unknown ID with create=false returns null. Seat numbers 0 and 1 stand for host and challenger. Only seated players can read.

| Call | Result |
| --- | --- |
| create(credential) | 201 with id, seat, invite and expiresAt |
| join(credential,id,invite) | 200 with the assigned seat |
| close(credential,id) | 200 when the host revokes a waiting invitation |
| command(credential,id,{expectedSeq,commandId,action}) | 200 with accepted seq and commandId |
| read(credential,id,after=0) | Current state, rules, own seat, terminal and ordered events after cursor |

Share the invite privately. A 32-byte random capability expires after ten minutes. SQLite stores the match-scoped digest and erases it when redeemed or revoked. A lost join reply can be recovered with read. A lost create reply requires creating a fresh invitation. There is no lobby or public route.

Rules are pinned to private-duel-v1. Both sides start with six HP. Strike deals two damage. Guard reduces the next incoming strike by one. Mark adds two to the next outgoing strike. Neither buff stacks. The host opens. Each accepted action consumes one turn. Knockout wins, otherwise reaching 40 actions draws. A command key belongs to one seat. Its sequence is the shared duel sequence. Repeating an accepted key with identical content returns the original receipt even after the match ends. Snapshot, move and immutable terminal record commit together. The terminal event identifies winner seat or draw and advances no Passport, standings, XP or balances.

Run `node --test duel.test.mjs`. Tests use actual local SQLite and a localhost-only HTTP command harness. Authentication uses the shared Passport credential routines with a digest-store double. No production listener or Worker deployment is included.
