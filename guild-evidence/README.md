# Guild evidence MVP

Requires Node 24 and its built-in SQLite and Web Crypto modules. Run `node --test *.test.mjs` in this directory. The module opens no network listeners.

Use `definition(trialId)` for the ordered states and allowed actions. Submit a dense JSON array of exactly three actions in state order. `evaluate(trialId,input)` returns pass status, individual checks and remediation. Recovery simulates two possible commit histories over a four-action bound. Focus checks entry, final tab and dismissal. Steward checks ticket read, approval and authorized refund. These checks measure submitted choices on authored synthetic cases.

Service integration from index.mjs:

    const service = await openEvidenceService({database, keys});
    const result = await service.issue({subject, trialId:'recovery',
      input:['lookup','retry-original','stop']});
    const valid = await verifyReceipt(result.receipt,
      {subject,trialId:'recovery'}, keys.publicKey);
    service.close();

Use an authenticated server-assigned subject, a service-controlled database path and pinned verification key. Accept JSON data only, with an ingress size cap before parsing (e.g. 1 KiB for the decision table). Issuance accepts only enumerated actions. The service supplies all authority fields. The key generator creates non-exportable test signing keys in memory. The service signs canonical ordered primitive values and verifies against an externally supplied public key. The receipt binds the first successful input digest, subject, trial, synthetic revision, fixture/rubric digests, issuer, key ID, schema, outcome, purpose and practice audience. Bump revision when interpreter semantics change.

The unique persistent SQLite completion row is the practice milestone; duplicate submissions return its original receipt with issued=false, including after database reopen with the same keys. When reporting a rerun, its checks describe that run and its receipt describes the first completion. Rechecking a receipt has no side effects. No competitive entitlement path exists.

Before a hosted release, integrate authenticated sessions, request size/rate limits, stable managed keys with rotation and historical verification, and database backup/restore. Reopening an existing completion with a different test key fails closed. Keep practice/test keys outside any competitive trust store.

## Separate opt-in repository provenance gate

GitHub documents anonymous listing of public run artifacts and retrieval of public artifact metadata. The REST artifact download endpoint documents Actions read permission and omits the anonymous-public exception. The GitHub website requires sign-in and repository read access for artifact downloads. Listing metadata does not prove the contents of a report or its association with a specific run attempt. [REST artifact endpoints](https://docs.github.com/en/rest/actions/artifacts) · [Workflow artifact downloads](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)

Keep repository linking disabled until a credential-free, case-level evidence path binds repository, exact commit, run, attempt and approved report digest. Require maintainer authorization, separate publication consent, and rejection tests for fork, expired, mismatched and substituted evidence. Do not ingest raw CI logs or execute repository code. Only official documentation was consulted. This module has no GitHub integration.
