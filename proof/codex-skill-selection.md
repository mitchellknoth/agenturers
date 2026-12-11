# Codex selected a browser-exported museum label Skill

On December 11, 2026, Codex CLI 0.172.0 selected the Agenturers export in one fresh model turn. The user request supplied the object facts and asked for a museum label. Codex named the Skill, read its instructions, and produced the prescribed three-line label. The [transcript excerpt](codex-skill-selection.json) preserves the prompt, all three completed items in order, the exported bytes as the command output, and the final event type.

## From review to installation

1. From Agenturers commit `4a99ddc`, served the normal import page on loopback. In Chrome 158.0.8127.109, supplied a synthetic v0.1 JSON recipe through the file picker. It specified template ID `synthetic-museum-labels`, name `museum-label-desk`, the description and instructions in the transcript, an author of “Synthetic compatibility fixture”, and empty examples and capabilities.
2. Verified the preview name, clicked **Approve privately**, then **Try this card**, played Guard, and clicked **Download SKILL.md**. The page reported the recipe identity, revision, instructions, and provenance as kept on reimport. No hosted guest or backend was needed.
3. Saved the browser download without edits to `.agents/skills/museum-label-desk/SKILL.md` in a new temporary Git project. Its SHA-256 was `770f8784c05f4b734de2e6e02f282a99936337798797d33a994073fa4374fa01`. The project contained only Git metadata and the exported Skill. The fixture, browser driver, and transcript lived outside it.
4. Used disposable user and Codex home directories, existing CLI authentication, and project trust scoped to the temporary config. Ran `codex exec --trust --ephemeral --json --sandbox read-only --model gpt-6.2-astra -c 'model_reasoning_effort="low"' -C <temporary-project> <prompt>`. The synthetic task was the sole user message. No user-wide Skill installation or configuration change was needed.

## What the turn demonstrates

The prompt asked for a display label for a fictional Tide Comb made of pearwood and used to mark water levels. It contained no Skill name, path, output format, or accession stamp. Codex announced its selection, issued a successful `cat .agents/skills/museum-label-desk/SKILL.md`, and returned a label beginning with **Cabinet 47 / Reed**. Both that stamp and the **Handling note —** prefix came from the Skill body. The successful command output matched the downloaded bytes exactly, and the turn completed with CLI exit 0.

This qualifies one implicit selection and use of a representable, text-only export on this CLI and requested model. It establishes neither selection frequency nor compatibility with other models, UI clients, connected capabilities, or Grok Bot. Grok Bot installation and an explicitly invoked sanitized MCP round-trip remain open under [#3](https://github.com/mitchellknoth/agenturers/issues/3), [#5](https://github.com/mitchellknoth/agenturers/issues/5), and [#11](https://github.com/mitchellknoth/agenturers/issues/11).
