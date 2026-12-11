# C1 staging runtime

From the repository root, run `mise trust && mise run staging-dev`. Open [the import page](http://127.0.0.1:8788/import.html) or [the guest board](http://127.0.0.1:8788/). Wrangler serves the static client and Match/Passport Worker from the same origin. The default port is 8788 and local Durable Object state lives in `staging/.wrangler/state`. Override either with `AGENTURERS_STAGING_PORT` or `AGENTURERS_STAGING_DATA`.

Run `mise run staging-check` to build the deployment bundle without uploading and exercise the package under local workerd with disposable state. The check walks the pages’ styles and module imports, including the shared Hollow Meridian reducer, and plays a guest’s imported move through the public API. The native CI suite also runs this smoke test.

## Browser integration

Use origin-relative URLs. `POST /guest` sets the host-only guest cookie. After explicit approval, `POST /cards` accepts the three fields from `combatApproval(approvedCard)`. Pass only the returned `copyId` and `combatRevision` to `POST /matches`, then use `/matches/{id}` and `/matches/{id}/commands` for reconnect and moves. The [server contract](../match-server/README.md#approved-guest-cards) describes replay and settlement. Static assets and API calls share the guest cookie origin. The reviewed recipe and downloads are local to the browser.

The build packages HTML, CSS and JavaScript modules in `client/` and `client/portable/`, plus the two public encounter modules used by practice. Add new publicly served asset directories or file types to `build-assets.mjs` and the native smoke test as needed. Guild and duel services currently run on the separate Node proof server. The browser integration owns its connect policy and the transition from private review to the server-backed board.

## Cloudflare target

The dedicated Worker name is `agenturers-c1-staging`. Its two SQLite Durable Object namespaces belong to that script through the v1 migration. The configuration enables workers.dev and has no custom-domain routes or cross-script bindings.

For an authorized staging release, authenticate Wrangler to the intended account, then run from the repository root:

```sh
mise run staging-check
mise exec -- npx --no-install wrangler deploy --config staging/wrangler.jsonc
```

Use the HTTPS workers.dev URL printed by Wrangler for hosted verification. A local dry run and a CI smoke test establish packaging and local runtime behavior. The hosted browser journey requires a staging deployment and the integrated browser flow.

## Guest beta controls

The dedicated Worker enforces an absolute seven-day session lifetime in the guest's Passport. Cookie and bearer authentication check the same deadline. The browser retains its session-cookie behavior. A pre-control Passport has no issuance timestamp, so its seven-day grace starts at the first successful authentication under the new Worker. Use does not extend either deadline. Expiry returns 401 and preserves the Passport, matches and settlement data. A new guest has a different identity.

The following values in `staging/wrangler.jsonc` are rehearsal settings. An operator must select the hosted cohort and traffic settings against the measured C3 envelope before opening a beta.

| Setting | Repository value | Scope |
| --- | --- | --- |
| `GUEST_ADMISSIONS` | `open` | Only the exact value `open` permits a new guest. Use `paused` to close issuance. |
| `GUEST_ADMISSION_CAP` | 100 | Hard cumulative reservation limit across locations and Worker restarts. |
| `SOURCE_RATE` | 600/minute | API requests before authentication, per Cloudflare client IP. Shared networks share this allowance. |
| `SIGNUP_RATE` | 20/minute | Valid guest issuance requests combined at one location. |
| `PLAYER_RATE` | 120/minute | Authenticated Passport, card and match requests combined per verified player at one location. |
| `MATCH_CREATE_RATE` | 6/minute | New match attempts per verified player at one location. |

The four rate bindings return HTTP 429 with a 60-second Retry-After header. Wait before retrying, and reuse the pending command ID and sequence. Keep each binding's namespace ID distinct within the account. Edge rate limits are approximate per location. The cumulative cap is enforced separately by one synchronous SQLite reservation per new guest. [Cloudflare rate-limit semantics](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)

**Pause and resume admissions.** Set `vars.GUEST_ADMISSIONS` to `paused` in the dedicated Worker config. For loopback, restart `mise run staging-dev` on the same persistence directory. For an authorized hosted change, roll out the updated config through the dedicated staging deployment procedure above. Once applied, a new `POST /guest` returns 503 and no cookie. A valid existing guest can still read its Passport, resume its pinned board, retry an accepted move, and start another match subject to its normal limits. An in-flight reservation can finish. This signup pause does not quiesce writes for disaster recovery.

To reopen, restore `open` and apply the config. The reserved Passport object named `beta-admissions-v1` retains the counter. An operator with read access to that object's SQLite database can read `SELECT used FROM admissions WHERE singleton=1` after the first reservation. Before raising the cap, account for guests issued before this control and for reservations spent on interrupted issuance. Lowering the cap below the current count closes new admissions. Expiry, rollback to a compatible revision, and toggling the switch do not free slots. Preserve the reserved object when restoring Passport state. Rolling back to pre-control Worker code removes enforcement and requires a separate ingress restriction.

Run `mise run staging-check` to exercise small quotas, concurrent admission at the cap, authenticated play, and pause/reopen against disposable native state. Hosted propagation, edge behavior and the release ceiling still require operator verification.
