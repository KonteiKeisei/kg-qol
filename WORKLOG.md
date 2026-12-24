# Work log

Shared between Claude Code and Codex. Newest entry at the top.
Read this before you edit. Add an entry before you start, and update it when you finish.

## 2026-12-24 01:08 | Claude | done
Task: Make the GitHub repo public at the user's request, with install links and a note that KG QoL is for Keisei Gaming games. 1.12.39.
Files: module.json, README.md, CHANGELOG.md, tools/release.mjs, tests/release-notes.test.mjs, dist
Result: Built 1.12.39 (42 files). 88 tests pass. module.json has url, manifest and download; the release tool stops if download does not match the version. Repo made public and v1.12.39 released on GitHub (the commit tagged v1.12.39).
Left: Install on live by Manifest URL. Alt+click to the party token (1.12.38) is not tried in Foundry.

## 2026-12-24 00:55 | Claude | done
Task: Flash bar: Alt+click a PC riding in a party token goes to the party token. Also the new release rules (V14, Changelogger). 1.12.38.
Files: scripts/flash-level.mjs, scripts/flash-movement.mjs, scripts/main.mjs, tests/flash-level.test.mjs, tests/release-notes.test.mjs (new), tools/ (new), module.json, CHANGELOG.md, README.md, dist
Result: Built 1.12.38 (42 files: 1.12.37 plus release_notes.txt). 87 tests pass (5 new). A portrait with no token of its own falls back to the party token holding that actor, KG parties first, retired ones never. module.json minimum is 14; main.mjs registers with 3DS:ATLAS at setup; tools/release.mjs builds the zip and stops without a CHANGELOG entry or if the zip exists. Not copied to local Data/modules. Committed with 1.12.37 at the user's request, one commit each. Pushed (25ee070) and released on GitHub as v1.12.38.
Left: Not tried in Foundry. Install on live.

## 2026-12-21 00:04 | Claude | done
Task: Item Piles dollars and cents without editing Item Piles: display conversion, currency reset guard, companion-off warning. 1.12.37.
Files: scripts/item-piles-money.mjs (new), tests/item-piles-money.test.mjs (new), module.json, CHANGELOG.md, README.md, dist
Result: Built 1.12.37 (41 files, 1.12.36 layout plus the new script). 82 tests pass (6 new). Tested in an isolated Foundry 14.371 / dnd5e 6.1.1 with official Item Piles 3.4.0 and itempilesdnd5e 1.2.0: shop, buy window, chat card, loot table, coin edit, exact transfer, currency reset guard from 1.0.9, companion-off warning, D&D coins unchanged. Stock bug, not ours: API.transferCurrencies without exact throws in 3.4.0. Not copied to local Data/modules. No commit.
Left: Install on live with official Item Piles 3.4.0. Not tested: a second client logged in as a player, KG Pile Sheets' own windows, selling.

## 2026-12-20 | Claude | done
Task: v14 mirrored tiles: frame beside the image after Mass Edit's H flip (anchor 0 -> 1 with scaleX -1). Convert old flipped tiles on scene load, fix H flips as they save. 1.12.36.
Files: scripts/tile-mirror-fix.mjs (new), tests/tile-mirror-fix.test.mjs (new), module.json, CHANGELOG.md, README.md, dist/kg-qol v1.12.36.zip
Result: Built 1.12.36 (40 files, 1.12.35 layout plus the new script). 76 tests pass (7 new). preCreateTile/preUpdateTile center the anchor on a mirrored axis when a flip saves (keeps Mass Edit's frame center); canvasReady (active GM) converts old flipped tiles keeping the image where it is drawn, with a notification. World setting tileMirrorFix (default on, reload, v14 only). Tested in kg-scratch with Mass Edit's own MassTransformer: H flip, unflip, rotated H, V flip and a tile created mirrored all end with frame = image in place; with the hooks off the bug reproduced (anchor 1, image +1 width), and a scene reload converted it with the image unmoved. Test scene deleted. Copied to local Data/modules. Committed at the user's request in two commits on main: 05c9304 (the uncommitted 1.12.34 and 1.12.35 work from 2026-12-14) then this 1.12.36 commit. Not pushed.
Left: Install on live. Live Jacques and pierre-jackson-hair tiles on "The Rat" convert when the GM loads that scene.

## 2026-12-14 12:10 | Claude | done
Task: Epic group roll (Flash, leader with help): the leader can pass the lead; the next in line by bonus leads. 1.12.35.
Files: scripts/flash-epic.mjs, styles/flash-epic.css, tests/flash-epic.test.mjs, module.json, CHANGELOG.md, README.md, dist/kg-qol v1.12.35.zip
Result: Built 1.12.35 (39 files, same layout as 1.12.34). 69 tests pass (new pass-lead test). Pass lead button on the leader's Epic card (owner or GM); ranking shipped in kgFlash, passes synced on module.kg-qol socket; calculate() sends only the current leader as Flash's candidate so the chat card scores the new leader. Tested in kg-scratch with GM + Test Player: player passed Renwick (+10), Galadin led on both clients, card scored 14 + 2 = 16 vs DC 12. kg-scratch Epic Rolls and Ripper's System Abstraction restored to disabled. Also updated local third-party modules at the user's request (3ds-atlas, calendaria, ddb-importer, baileywiki-content, epic-rolls-5e 7.0.3, instant-range); kg-* and item-piles (junction) skipped. Copied to local Data/modules. No commit.
Left: Install on live. Epic 7.0.3 requires ripper-system-abstraction enabled. KG Realms challenges (own Epic call) have no Pass lead yet.

## 2026-12-14 10:40 | Claude | done
Task: Perf: skip Tidy 5e's same-text theme rule swap on every sheet redraw (it forced a whole-page style re-check). 1.12.34.
Files: scripts/tidy-theme-guard.mjs (new), tests/tidy-theme-guard.test.mjs (new), module.json, CHANGELOG.md, dist/kg-qol v1.12.34.zip
Result: Built 1.12.34 (39 files). All 9 test files pass. Tested in local Foundry with the live module set: re-check after a redraw 77.6 -> 28.4 ms, HP update 298 -> 233 ms (97-item character); colour change applies and reverts, rule count stable. Client setting tidyThemeGuard (default on, reload). Copied to local Data/modules. No commit.
Left: Install on live.

## 2026-12-14 04:20 | Claude | done
Task: Perf: Flash Trim reads its own switch once; indexed world setting lookup (game.settings.get was a linear search). 1.12.33.
Files: scripts/flash-trim.mjs, scripts/settings-index.mjs (new, first in esmodules), tests/settings-index.test.mjs (new), module.json, CHANGELOG.md, dist/kg-qol v1.12.33.zip
Result: Built 1.12.33 (38 files, same layout as 1.12.32). All 8 test files pass; index matches core getSetting through add, duplicate, replace, delete, clear and _initialize refill. Client setting settingsIndex (default on, reload) turns it off. Console check: kg-depth-perception/tools/settings-index-check.js. No commit. Codex's uncommitted 1.12.26-1.12.32 changes are in this build and were left as they were. Not copied to Data/modules (still 1.12.25 there).
Left: Live check 2026-12-14 passed: 2797 settings, 0 mismatches, 55940 lookups 1471.7 ms core vs 9.9 ms index. Still to do: a new perf trace on live. Committed ba5275e at the user's request, including Codex's 1.12.26-1.12.32 work (user said commit it all).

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
