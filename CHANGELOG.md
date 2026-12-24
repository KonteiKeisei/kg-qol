# KG QoL changelog

## 1.12.39

- KG QoL can be installed from its Manifest URL, and Foundry's update check finds new versions.
- The module's description and readme say it is made for Keisei Gaming games, not for the public.

## 1.12.38

- Flash Token Bar 5e: Alt+click someone who has no token of their own because they ride in a party token, and you go to the party token. This works on the PCs tab and the Group tab, in KG Realms and KG Cities worlds.
- Update notes now open in 3DS:ATLAS's Changelogger, when that module is active.
- Needs Foundry 14.

## 1.12.37

- Item Piles shows US money as dollars and cents ($1.25, 75¢) in shops, buy windows and chat cards, for worlds whose five coins are worth 100, 25, 10, 5 and 1. Item Piles itself is not edited, so its updates don't undo this. Worlds with D&D coins look the same as before.
- Keeps those coins set up correctly: Pennies as the primary coin, the right rates, and a plain label for each coin (dol, qtr, dime, nkl, penny) that Item Piles can read back. The list it replaces is written to the console.
- An Item Piles update can no longer replace a world's own currencies with PP/GP/EP/SP/CP.
- The GM gets a warning when "Item Piles: D&D 5e" is off, since shop prices are wrong without it, and it says why it is off.
- World setting "Item Piles: dollars and cents" (default on, reload) turns all of this off.

## 1.12.36

- Mirrored tiles on Foundry v14 keep their frame on the image. v14 draws a mirrored tile's frame (outline and grab area) and its image apart unless the anchor is centered. Mass Edit's H/V flip (Baileywiki Scenescapes) set the anchor to the far edge, so the image jumped one tile-width away from its frame. Flips are now saved with a centered anchor, so the tile flips in place with the frame on it.
- Tiles already flipped the old way are lined up when a scene loads (active GM only): the image stays exactly where it is and the frame moves onto it. A notification says how many were fixed.
- World setting "Keep mirrored tile frames on the image" (default on) turns both off.

## 1.12.35

- Epic group rolls from Flash (Leader with help): the leader's card has a Pass lead button for the actor's owner and the GM. The next best bonus leads instead, and the one who passed rolls as a helper. The chat card scores the new leader. Useful when the best bonus rolls at disadvantage, such as Renwick in sunlight.
- The Leader label now moves with the lead instead of staying on the first card.

## 1.12.34

- Faster Tidy 5e sheet redraws. Tidy removed and re-added each open sheet's theme colour rule on every redraw, even when the colours were the same, which made the browser re-check the style of the whole page (about 50 to 80 ms each time, on every client with a Tidy sheet open). KG QoL now skips the swap when the rule comes back unchanged. Real colour changes still apply. Client setting "Faster Tidy sheet redraws" turns it off.

## 1.12.33

- Faster setting lookups. Foundry searched every saved setting on each game.settings.get; KG QoL keeps an index so each lookup is direct. Flash Token Bar renders and level changes read settings often. Client setting "Faster setting lookups" turns it off.
- Flash trim reads its own on/off switch once instead of on every Flash setting read.

## 1.12.32

- Fix Flash's Always Public default for group requests on Foundry v14. The GM dialog now selects Public instead of falling back to Player's Choice. Explicit privacy choices are preserved.

## 1.12.31

- Check Flash's submitted group roll before it creates a chat card, even if the dialog render hooks were missed. Show the GM why a request went to Flash.

## 1.12.30

- Offer Epic for both public roll modes in Flash group requests. Log chooser fallbacks and send completed rolls in the format Epic Rolls 7 expects.

## 1.12.29

- When a GM opens a scene, repair tokens whose original Actor is missing if exactly one sidebar Actor matches the token name. Report repairs and open an Actor picker for unresolved tokens. Scenes without orphaned tokens stay silent.

## 1.12.28

- Better Levels on gridless scenes has a **Draw Freeform Stair** option. Trace the stair artwork with the mouse to create a polygon Region with a Change Level behavior between the selected floors.

## 1.12.27

- Correct Better Levels 2.1.3 stair and ladder geometry on gridless Foundry v14 scenes. Stair Paint uses the scene's configured grid size for its invisible placement squares, and Rectangle stairs draw treads over their region.

## 1.12.26

- Tidy hover roll details read the current dnd5e 6 fields for proficiency and ability, skill, tool, initiative, death save and concentration bonuses. Older dnd5e versions retain their original field paths. Fixes the compatibility warnings when hovering checks and saves.

## 1.12.25

- One-click Battle Master maneuvers: Chris's Premades' grouped **Maneuvers** damage bonus (a search box under one row, which picking a maneuver doesn't tick) is split into one row per maneuver. Each row adds the superiority die and spends one when the maneuver fires. Applied to every world actor on load and to maneuvers as they're added. The new setting is on by default; switching it off puts the grouped row back.
## 1.12.24

- Flash Token Bar: Alt+click a portrait to go to the token. On another level (Foundry 14) that level comes into view with the token selected and centred, the way a click in Foundry's Placeables tab does; on this level the map pans to it. Alt+Shift+click keeps the other picks. A plain click only picks now (no pan); right-click and double-click (opens the sheet) are Flash's own. Replaces 1.12.22's level switch, which waited for a selection that never came through.
- Flash Token Bar: the horizontal bar fits its tokens too (Flash capped it at 40% of the window width), and the pull tab sizes its width. The tab follows the pointer whether the bar floats, is centred or is docked.

## 1.12.23

- Flash Token Bar: the token list fits its tokens instead of scrolling past 60% of the window height, and a pull tab in the bar's lower right corner sizes it. Double-click the tab to fit the tokens again. Kept per user and device. Vertical layout only.

## 1.12.22

- Flash Token Bar on Foundry 14: picking a token on another level from the bar now switches the view to that level, with the token selected and centred. The bar adds to the selection, and Foundry only switches level for a plain canvas click. Picking several at once (select all) switches only when none of them is on the level in view. Canvas clicks and box selections are unchanged.

## 1.12.21

- Marked compatible with Foundry 14, after a review against Foundry 14.371 and dnd5e 6.1. Foundry 13 still works.
- First commit of the 1.12.1 to 1.12.20 work to the repository.

## 1.12.20

- Fix Tidy 5e's vehicle sheet refusing changes to currency and other fields ("_onChangeInputDelta is not a function"). Math such as `+1000` works there again.

## 1.12.19

- Remove the repeated concentration prefix from Tidy's tooltip.

## 1.12.18

- Add Tidy tooltip details for carry weight, movement, senses, concentration, next class level, and roll bonuses. Keep existing Tidy reference text in the tooltip.

## 1.12.17

- Fix garbled separators in the Tidy spell progression summary.

## 1.12.16

- Tidy 5e spell progression uses a gold wand beside the class label, sized to match the original-class marker.

## 1.12.15

- Tidy 5e character sheets show a spellbook beside spellcasting classes. The hover card shows the class's spell slot progression and highlights its current level.

## 1.12.14

- Active Effect changes have a searchable attribute browser, known value choices, examples for freeform entry, and automatic mode selection for documented fields.

## 1.12.13

- Flash contests open with the two character names and reveal the winning character's portrait behind the result during the stinger.

## 1.12.12

- Flash contested rolls in Epic name the winner or show a tie. The first participant is the initiator and appears on the left. The stinger reflects the initiator's outcome.

## 1.12.11

- Epic roll cards hold for 700 ms and fade in place. The exit no longer interrupts the final roll animation with a full-screen slide.

## 1.12.10

- Completed Epic rolls hold in place for 200 ms before the cards begin to exit. The audio handoff starts immediately and runs independently of the visual hold.

## 1.12.9

- Epic success and failure banners now fade out with their selected tracks. The appearance editor includes checkboxes to loop and fade in the main roll music.

## 1.12.8

- Epic Rolls now fades the intro track over 250 ms and starts the success or failure track as soon as the fade ends. The outcome audio no longer waits for the card animation.

## 1.12.7

- Epic roll cards now have their own height control in the live appearance editor. Taller banners leave more room for the image without enlarging the cards.

## 1.12.6

- Fixed Epic leader roll updates on clients that do not own the leader, so helper controls unlock for players.
- Epic advantage and disadvantage now show their selection without hovering, with keyboard support on owned actors.

## 1.12.5

- Moved Epic Rolls appearance settings into a dedicated editor with a live banner preview, image picker, and explicit Save and Cancel actions. Existing settings carry over.

## 1.12.4

- Added world controls for Epic Rolls presentation width and height, banner image fit and focus, and banner saturation, brightness, contrast, hue, sepia, and blur.

## 1.12.3

- Resolve Epic Rolls banner paths against the Foundry server and show Epic's default banner if the selected image fails to load.

## 1.12.2

- Flash group configuration and contested roll dialogs offer Epic Rolls for public ability checks, saves, skills, and tools. Contests also support custom dice formulas. Leader with Help keeps helpers locked until the leader rolls.
- Added an Epic Rolls banner image world setting. It applies to Flash and standalone Epic presentations.

## 1.12.1

- Flash Token Bar 5e: "Only show actors with tokens" is set back on at every world load, with the other table settings. KG Realms 0.98.0 to 0.98.1 and KG Cities 0.17.6 to 0.17.7 could leave it saved off, which listed every actor and group in the world on Flash's bar on every scene.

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
