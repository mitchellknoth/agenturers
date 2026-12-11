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
