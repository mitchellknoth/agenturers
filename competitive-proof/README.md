# Competitive proof reference gate

Run `node --test gate.test.mjs` with Node 24. This local module returns a simulated decision. It has no endpoint, persistence, rewards or competitive entitlement integration.

The test harness creates an ephemeral Ed25519 signer. The caller supplies its pinned public key separately from the report bundle. Signature verification authenticates the locally signed statement and its SHA-256 digest of exact UTF-8 report bytes. Every source identifier is invented. The policy requires the fixture player, stable agent revision, source repository and commit, run and attempt, signer workflow path and commit, fixture ID, rubric ID and rubric version. The same pins apply to every decision.

After provenance succeeds, the gate parses at most 1 KiB of report data. Rubric recover-one-order v1 invokes the trusted sibling guild-evidence recovery evaluator on three enumerated actions. It checks the absent and already-committed histories and requires both to pass. Even a signed score of 100 receives a denial for an unsafe retry. Editing those inputs invalidates their signed digest. Replacing the digest invalidates the signature. A valid replay is evidence of the supplied table's behavior on these two histories. The fixture signer offers no evidence that a live agent produced the table.

## Future repository-linked gate

GitHub CLI can constrain the artifact subject, source repository and commit, signer workflow and signer digest. The verified certificate identifies the workflow. Workflow-supplied predicate data can still contain an inaccurate score. Guild would need to bind run attempt and player independently and apply the selected rubric to authenticated report bytes. [CLI verification manual](https://cli.github.com/manual/gh_attestation_verify) · [Artifact attestations](https://docs.github.com/en/actions/concepts/security/artifact-attestations)

The CLI verifies a file already available to the verifier. A public repository and discoverable attestation do not establish permission or ability to retrieve a run artifact. GitHub's web download flow requires sign-in and repository read access. Verifying an allowed acquisition path and exact run-attempt association remains an independent release gate. No GitHub API or CLI calls were made for this reference. [Artifact download requirements](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)
