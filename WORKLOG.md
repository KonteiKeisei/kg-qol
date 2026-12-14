# Work log

Shared between Claude Code and Codex. Newest entry at the top.
Read this before you edit. Add an entry before you start, and update it when you finish.

## 2026-12-14 04:20 | Claude | done
Task: Perf: Flash Trim reads its own switch once; indexed world setting lookup (game.settings.get was a linear search). 1.12.33.
Files: scripts/flash-trim.mjs, scripts/settings-index.mjs (new, first in esmodules), tests/settings-index.test.mjs (new), module.json, CHANGELOG.md, dist/kg-qol v1.12.33.zip
Result: Built 1.12.33 (38 files, same layout as 1.12.32). All 8 test files pass; index matches core getSetting through add, duplicate, replace, delete, clear and _initialize refill. Client setting settingsIndex (default on, reload) turns it off. Console check: kg-depth-perception/tools/settings-index-check.js. No commit. Codex's uncommitted 1.12.26-1.12.32 changes are in this build and were left as they were. Not copied to Data/modules (still 1.12.25 there).
Left: Live check 2026-12-14 passed: 2797 settings, 0 mismatches, 55940 lookups 1471.7 ms core vs 9.9 ms index. Still to do: a new perf trace on live.

## 2026-12-13 22:57 | Codex | done
Task: Correct Flash public default in v14 before the GM submits.
Files: scripts/flash-epic.mjs, tests/flash-epic.test.mjs, module.json, CHANGELOG.md, dist
Result: Built 1.12.32. Verified ZIP, syntax and 66 tests. Flash and dnd5e field simulation changed playerchoice to public. No commit. Unrelated edits untouched.
Left: Live Boston confirmation.

## 2026-12-13 22:51 | Codex | done
Task: Handle Flash dialog results before chat and report bypasses in Foundry.
Files: scripts/flash-epic.mjs, tests/flash-epic.test.mjs, module.json, CHANGELOG.md, dist
Result: Built 1.12.31. Verified ZIP, all module syntax, 58 tests and bundled Flash dialog helper with simulated save. No commit. Unrelated files unchanged.
Left: Confirm live Boston behavior. Pasted log had no Epic traces.

## 2026-12-13 22:46 | Codex | done
Task: Package Epic fixes in KG QoL 1.12.30.
Files: module.json, CHANGELOG.md, dist/kg-qol v1.12.30.zip
Result: Built 1.12.30. Verified ZIP and three changed files against 1.12.29. 50 tests passed. No commit.
Left: Live world verification.

## 2026-12-13 22:40 | Codex | done
Task: Diagnose Epic group chooser bypass and log fallbacks.
Files: scripts/flash-epic.mjs and related tests
Result: Fixed public mode matching and Epic 7 result format. Added dialog and chat diagnostics. 50 tests passed. No build or commit. Pre-existing changes in manifest, docs, Tidy, Better Levels and orphaned tokens left alone.
Left: Confirm the affected world uses the reproduced mode mismatch in live Foundry.
