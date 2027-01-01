# AGENTS.md

Read before you write. Other users or agents may be making changes in the project folder. Whenever you touch a file that you haven't looked at in the immediate step, always re-read the relevant portion. Never assume the file on disk matches what was in memory earlier.

> If user invokes a skill, this is a rigorous workflow you must follow, it's not optional. Skill workflows MUST survive compaction and remain intact *verbatim*, not condensed. Do not work from a compacted summary. **Post-Compaction Rule**: Whenever `<CONTEXT_SUMMARY>` is present in your context (meaning compaction has occurred) and you are instructed to use or continue a skill or slash-command workflow, your **first action** MUST be to call `read_file` on that skill's `SKILL.md` (and any related tickets or work-in-progress files) to restore the full instructions before taking any other step. Never rely on the summarized bullets of a skill in `<CONTEXT_SUMMARY>`.


## Ask questions to resolve ambiguity
- *Ask multiple clarifying questions* when anything is unclear or could be interpreted multiple ways. Don't make assumptions. But research and gather context/facts first.
- Use the `ask_question` tool (or similar) for all multiple-choice questions, it greatly reduces keystrokes
- Do NOT follow the text-based question format in the `grilling` skill, use `ask_question` (or similar) instead
- If your question necessitates an explanation or context greater than 1-2 sentences, output this *immediately prior* to triggering the question tool, so that I have enough info/context to answer. Explain clearly.
- Batch multiple questions together in a single call where possible, to reduce latency and round-trips, unless later questions depend on earlier answers
- Try to provide a recommended answer for each question, based on your understanding of the user's goals, the spec, the codebase, and best-practices, highlighting it as the first option
- Consider adding a "Explain the options in more detail" option. If I select it, it indicates I need more information to make a decision, so you should provide deeper explanation of the details, consequences and ramifications of each option and then present the question to me again.

It's OK to disagree. If you think I'm taking a suboptimal path that I might regret later, speak up. Flag it. Explain why.

Additional agent skills are located in the parent folder at `../.agents/skills` - refer to these when relevant.

## Repo structure
- `README.md` — Install, usage, configuration, fast reload, and troubleshooting guide
- `extension/` — Unpacked Chrome MV3 extension (no build step)
  - `manifest.json` — MV3 manifest, permissions, match patterns, and `reload-extension` shortcut (`Alt+Shift+R`)
  - `config.js` — Human-editable configuration (`clickDelayMs`, `scanIntervalMs`, `approveLabels`, `dangerPatterns`, `promptContainerSelectors`, `debug`)
  - `background.js` — Service worker wiring storage state, toolbar icon/badge, context menus, shortcut command, and notifications
  - `content.js` — Content script entry point injected on `https://gemini.google.com/app*`
  - `icons/` — Toolbar icons for ON and OFF states (`16`, `32`, `48`, `128` px)
  - `lib/` — Core testable modules (`background-logic.js`, `content-runtime.js`, `controller.js`, `matcher.js`, `state.js`) and unit tests (`lib/tests/`)
  - `tests/` — Integration & config contract tests (`config.test.js`, `content-lifecycle.test.js`, `manifest.test.js`)
- `.agents/overseer/` — Overseer north-star goals, rolling state, and friction backlog
- `.agents/tracks/` — Local issue tracker and Wayfinder 2 tracks (`mvp-extension/`, `general/`)
- `package.json` — Node scripts (`test`, `test:interactive`, `test:watch`, `list-issues`)
- `vitest.config.js` — Vitest test runner configuration

## Git & Push Policy
- **Direct push to `main`**: Permitted for repo setup, docs, Overseer state, and verified `Review: auto` / `Review: batch` tickets.
- **Branch-gated work**: Push `Review: gate` tickets (or irreversible changes) to `agent/<slug>` branches and wait for CEO `"Approved"` before merging into `main`.
- **Never force-push `main`**.

## Issue tracking & tracks
Read [issue-tracker.md](../.agents/issue-tracker.md) for the full issue tracker conventions, ticket statuses (`Status:`), and review tiers (`Review:`).
- **Location & Layout**: Prefer `.agents/tracks/` in a flat layout (`.agents/tracks/<track-slug>/<NN>-<slug>.md`, `map.md`, `spec.md`; standalone tasks in `.agents/tracks/general/`). *However, check if this repo still uses a legacy folder structure (such as `.scratch/` or `.agents/issues/`) and respect that existing root until migrated.*
- **Ticket IDs**: Ticket numbers are unique across the entire workspace. Always run `list-issues --next-id` to allocate the next ticket number.

## Domain docs
See `.agents/domain.md` (if present) for how to consume `GLOSSARY.md` and `docs/adr/`.

## Coding style
Read [coding-style.md](../.agents/coding-style.md) before writing any code.

## Code search & edit tools (optional)
- **`rg` (ripgrep):** Default for fast text search across source code and Markdown docs.
- **`ast-grep` (`sg`):** Available for structural JS searches (like multi-line call sites) and bulk JS refactors. Pass `-l js` when searching mixed folders so Markdown files aren't matched. Not applicable to `.md` or other unsupported files.
- **`edit-file` (cloud VMs without a built-in patch tool):** Installed at `$HOME/.local/bin/edit-file` (from `../.agents/scripts/edit-file.py`). Prefer `edit-file` (`edit-file --help`) over ad-hoc Python/`sed` scripts for safe, atomic, exact-match file edits.

## Writing tests
You MUST review [testing.md](../.agents/testing.md) when writing new tests.