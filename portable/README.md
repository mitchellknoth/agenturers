# Portable recipe v0.1

Call `previewTemplate({format, text})` from [the browser module](../client/portable/index.mjs). The promise resolves to `{recipe, card, receipt}`. Rejections contain a fixed `code` and `field`. The function reads no other files, performs no network or storage operations, and evaluates no submitted code. In the browser, use a secure context for Web Crypto.

- **JSON** uses `format: 'json'` and the [2020-12 schema](template-v0.1.schema.json). A manifest can omit its revision for a new draft. If supplied, it must match the normalized content. Send a reviewed edit through the same function with the original template ID and the revision omitted. Unknown fields, versions, ambiguous duplicate keys, duplicate capability IDs, and unsafe text fail the whole preview.
- **Native Skill** uses `format: 'skill'` and the actual text of one selected SKILL.md. The supported frontmatter subset has required `name` (a valid Agent Skills slug) and `description`, optional `license`, and optional `metadata` containing `author` and/or `agenturers-template-id`. Use one scalar per line. Quote ambiguous scalars with JSON double quotes or YAML single quotes. Indent metadata keys with two spaces. A line containing only three hyphens closes the header. The remaining body is the instructions, including code fences and indentation. An edit reads the native body directly. An explicit ID preserves identity across native edits. Sidecars have no input role. Unsupported frontmatter and multi-file Skills are rejected.
- **Paste** uses `format: 'paste'`. Supply plain reusable instructions and optional `name` and `summary` alongside the text. The defaults are “Imported agent” and “Reusable instructions.” Plain paste declares no capabilities, provenance, or examples.

The caller should limit a selected file to the exported `maxSourceBytes` (64 KiB) **before reading it** and use strict UTF-8 decoding. Preview also enforces this byte limit before parsing and on the normalized JSON. It blocks binary controls, supported secret patterns, URLs and external file references. Diagnostics report field locations without echoing submitted text. A successful preview cannot establish the absence of confidential information.

## Identity and projection

The revision is the lowercase hex SHA-256 of UTF-8 compact JSON. The normalized object keys, in hash order, are schemaVersion, name, summary, instructions, examples, capabilities, provenance, and optional primaryClass. Text uses LF endings. Instructions and examples retain whitespace, while other text trims outer whitespace. Examples preserve order. Capability entries use id then required and sort by ASCII id. Provenance keys appear in author, license order when provided. A source without an ID receives `tpl-` plus the normalized object's digest. To compute the revision, prepend templateId to that object before hashing. The conformance test pins both digests. Preserve the returned ID when correcting a draft. These IDs identify recipes and revisions, while owned copy and creator identity belong to other layers.

The `hollow-card-v1` rules assign one existing Hollow Meridian action per class. The summary suggests Defense for protection terms, Offense for direct damage terms, and Utility otherwise. A creator's explicit primary class overrides the suggestion. The projection includes the reason, template and revision IDs, display name, rules version, five stats, and move. The recipe holds all source instructions.

| Class | Action | Power | Guard | Speed | Insight | Focus |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Offense | strike | 5 | 2 | 3 | 2 | 3 |
| Defense | guard | 2 | 5 | 2 | 3 | 3 |
| Utility | mark | 2 | 2 | 4 | 4 | 3 |

Capability declarations stay in the recipe. The transfer receipt names recognized declarations requiring a new setup (currently calendar), and lists other IDs as unsupported. Every required capability blocks activation in this preview, and active bindings are always empty. The card remains available for private practice.

Provenance records supplied attribution and license text. An empty provenance object conveys no license grant. The repository owner must select the specification license before redistribution. This milestone supplies a preview API and synthetic fixtures. Browser onboarding, Skill export, and native host invocation have separate acceptance gates in [the delivery spec](https://github.com/mitchellknoth/agenturers/issues/11).

## Local MCP preview

The stdio server exposes one tool, `preview_template`. Its implementation calls the same `previewTemplate` function used by private browser review. It returns the normalized `recipe`, current `hollow-card-v1` `card`, and transfer `receipt` as structured content, with a JSON text copy for text-only clients. Success returns the selected recipe's instructions to the calling host. Use reusable material that the owner has explicitly selected for that host.

From the repository root with Node 24:

```sh
npm ci
node --test portable/mcp/preview.test.mjs
```

For a private stdio client, set the command to the absolute path of Node 24 and pass the absolute path of `portable/mcp/server.mjs` as its only argument. Install dependencies in that checkout first. The client starts the process and exchanges MCP messages on stdin and stdout. No server URL or API key is required.

After initialization, call `tools/list`, then explicitly call `preview_template`. For example, the arguments below preview authored synthetic instructions:

```json
{"format":"paste","name":"paper-finch","summary":"Guard fictional exhibit cards.","text":"Sort the fictional exhibit cards by title."}
```

Use `format: "json"` or `format: "skill"` with the **contents** of a single selected file in `text`. Only paste accepts optional `name` and `summary`. The application enforces its 64 KiB source limit and checks the normalized recipe. Rejected tool inputs receive a generic error. The tool performs no account reads, storage, publishing, tool activation, or execution of recipe instructions. Host transcripts can retain successful inputs and results.

The SDK proof launches the server as a child process, discovers the single read-only tool, calls it with synthetic text, and calls it again with the resulting recipe exported as JSON and as a native Skill. It compares both returns to the browser parser's recipe, revision, game card and receipt. A separate input exercises unbound calendar setup, an unsupported required capability and blocked activation. The test also checks rejection and continued use of the same connection.

The recovered prototype archive (SHA-256 `15fe3e8908a7a657a4841f0e1f631c48a4fca320f15dba3ab16e4627ba20be16`) demonstrated a single read-only stdio tool with synthetic exhibit data. This implementation uses the current v0.1 formats and combat projection. The archive's experimental demo envelopes and fixture scores remain historical.

### Grok Bot host prerequisites

Grok Bot documents stdio commands running on the **Bot's cloud computer** and being available to all Bots on that account. For a private native trial, an authorized operator needs an isolated disposable account/Bot where that visibility is acceptable, the repo checkout and locked dependencies on that computer, Node 24, and permission to configure the stdio command. A local laptop path is insufficient. No HTTP endpoint is part of this server. [Grok Bot MCP support](https://docs.grok.com/grok-bot/mcp)

To qualify that host, observe it list the tool and explicitly invoke it with a synthetic recipe. Check the returned revision, projection, loss receipt and empty active bindings, then reimport its recipe in Agenturers. Local SDK success covers protocol behavior only. Native Grok Bot installation and invocation remain open. The web file/paste preview and download flow remains available. [Provider acceptance criteria](https://github.com/mitchellknoth/agenturers/issues/3)
