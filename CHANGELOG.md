# KG QoL changelog

## 1.12.0

- Flash Token Bar 5e trimmed to what the table uses (`scripts/flash-trim.mjs`). Removed, forced every load and hidden from Flash's settings: template options, other options, activity chat cards, auto block movement in combat, token vision on hover, roll ownership and consumption. Removed bar icons and their actions: filter actors, select all, toggle targets, teleport, transformation, place tokens, create group, toggle movement, heal selected, kill selected, open sheets. Group roll and roll request settings are set to the table's values on every world load. Setting: Flash Token Bar: trim to what the table uses. Flash's own files are not changed.

## 1.11.0

- Flash Token Bar 5e movement buttons and click swap, from Keisei Companion (`scripts/flash-movement.mjs`). Free movement, No movement and Combat turn only beside Flash's bar (GM). With Monk's TokenBar active they set Monk's movement; without it KG QoL stops players' token drags itself and follows combat. A click on a Flash portrait pans to the token; right-click picks without panning; one pick at a time.

## 1.10.3

- Monk's TokenBar tool requests (Thieves' Tools and the like) roll on dnd5e 5.x. Monk's passed the tool item where dnd5e expects its key (`scripts/monks-tool-fix.mjs`).

## 1.10.2

- Monk's Contested Roll can pick actors that have no token on the scene.

## 1.10.1

- Ignore game controllers (a client setting, on by default): headsets and other devices seen as gamepads no longer flood the game with key presses.

## 1.10.0

- Monk's TokenBar Request Roll redesigned, searchable actor pickers, Request auto-rolls, one open roll dialog per card row, Monk's settings applied once per world and device, Volumetric Templates kept on with volume percentage 1.
