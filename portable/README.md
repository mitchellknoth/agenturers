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
