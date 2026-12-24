# KG QoL

> **Made for Keisei Gaming games, not for the public.** This repository is public only so Foundry can install and update the module. It changes and locks settings to suit our tables, there is no support, and anything may change without notice.

To install, paste this into Foundry's **Install Module > Manifest URL**: `https://github.com/KonteiKeisei/kg-qol/releases/latest/download/module.json`

Small quality of life fixes for Foundry VTT v14.

## Guided Active Effect changes

In a D&D 5e Active Effect, open **Changes** and click **Browse** next to the attribute key. Search for terms like `temporary hit points`, `poison immunity`, `saving throw bonus`, or `token light color`. You can also search or enter the exact key.

The Value column lists choices when DAE, the data model, or KG QoL supplies them. Where the guide knows the required or recommended mode, it selects it when you pick the key or a preset. Hover over a freeform value for examples. For fields that support both presets and custom values, choose **Enter a custom value**. Review the row before saving the effect.

The browser reads the active DAE sheet's available fields, including registered Midi-QOL, Chris's Premades, and ATL fields. KG Light Condition keys appear when that module is active. Unmapped fields are searchable using available names, descriptions, and paths. They keep manual mode and value entry wherever the provider lacks guidance.

Turn it off in **Configure Settings > KG QoL > Guided Active Effect changes**.

## Spell slot progression in Tidy 5e

In a Tidy 5e Quadrone character sheet, open **Character > Character Traits** and hover or focus the gold wand next to a spellcasting class. Click to pin the table and press Escape to dismiss it. The table highlights the current class level and shows the slots granted by that class's progression in isolation. Subclass-granted casting and separate slot types such as Pact Magic use the progression configured by dnd5e.

Tidy hover roll details use the current roll fields on dnd5e 6 and the original fields on older systems, without reading deprecated compatibility getters.

## Mirrored tiles keep their frame on the image (Foundry v14)

In v14 a mirrored tile's frame (the outline you grab) and its image only line up when the tile's anchor is centered. Mass Edit's **H** / **V** flip, used by Baileywiki Scenescapes, moves the anchor to the far edge instead, so the image jumps one tile-width away from its frame and you have to grab empty space to move it.

KG QoL saves every flip with a centered anchor, so the tile flips in place with its frame on it. When a scene loads, the active GM's client also lines up tiles that were flipped the old way: each image stays exactly where it is and only the frame moves onto it, with a notification saying how many tiles were fixed. Mass Edit's files are not changed.

Turn it off in **Configure Settings > KG QoL > Keep mirrored tile frames on the image** (world setting, reload).

## Item Piles: dollars and cents

In a world where Platinum, Gold, Electrum, Silver and Copper stand for dollars, quarters, dimes, nickels and pennies, Item Piles shops, buy windows and chat cards show prices like **$3** and **75¢**. Item Piles is not edited, so you can update it normally.

- Needs **Item Piles: D&D 5e** turned on (version 1.2.0 needs Item Piles 3.4.0 or newer). Without it Item Piles reads 3 quarters as 3 pennies, and the GM gets a warning.
- In Item Piles' currency settings the labels read dol, qtr, dime, nkl and penny. Leave them that way: Item Piles reads them back when it moves coins.
- When you type an amount for Item Piles, such as in a loot table, use those labels: `2 dol 3 qtr`, not `$2.75`.

Turn it off in **Configure Settings > KG QoL > Item Piles: dollars and cents** (world setting, reload).

## Tidy 5e vehicle sheet saves again

From 13.8.0, Tidy 5e's Quadrone vehicle sheet throws `_onChangeInputDelta is not a function` when you edit currency, so nothing is saved. This module sends those edits to the handler Tidy's other sheets use, so plain values and math such as `+1000` or `-50` both work. Crew quantities still use Tidy's own code. Tidy's files are not changed, and the fix turns itself off once Tidy no longer has the bug. There is no setting.

## Effect icons scale with the token

Foundry sizes token effect icons from the grid size, not the token size. On a scene with tiny tokens (say 0.1 x 0.1) every icon ends up bigger than the token it belongs to.

This module shrinks the icons so none is wider than **20% of the token**. Icons that already fit, like on normal 1 x 1 tokens, are not touched. The full-token overlay effect (e.g. Dead) is left alone.

- **Custom D&D 5e radial status effects:** the icons always sit right on the token's ring (a dynamic ring's actual size, including its scale), at the angle Custom D&D 5e gave them. Too-big icons get smaller, gold ring and hover zoom included.
- **Core Foundry icons:** they shrink and restack in columns down the token's left edge.

Change the percentage in **Configure Settings > KG QoL > Max effect icon size**.

## Monk's TokenBar roll windows

**Request Roll** is redesigned:

- Who rolls on the left, with a searchable "Add a characterâ€¦" list (player characters first, then the other tokens on this scene, then every other actor you can see) and Party, Selected tokens, Last group and Clear buttons.
- What to roll on the right, in tabs: Skills (each with its ability), Saves (death save included), Checks and Dice. Ctrl-click picks more than one; right-click a die to roll fewer.
- One Request button that says what it sends, like "Request Perception Â· DC 10". "Request with Roll" is gone.
- The DC starts at 10 (âˆ’ and + step it), unless the window was opened with a DC already, such as an item's save button or a macro.
- Roll mode and Show DC sit in the footer; flavor text and Hide NPC names are under "More". Save as macro and copy macro are the two icons beside the tabs.

**Contested Roll**: each side is picked from the same searchable list: player characters first, then other tokens on this scene, then every other actor. An actor with a token on this scene rolls as that token; one without rolls as the actor. Opened from the token bar, one or two selected tokens fill the sides in order; otherwise both start empty. Opened by a macro or tile, the sides it was given stay. "Request with Roll" is gone here too.

Turn both off in **Configure Settings > KG QoL > KG layout for Monk's roll windows** (reloads).

**Request rolls for you.** When the GM presses Request in either window:

- A player character whose player is logged in: that player's roll dialog opens on their screen right away, no click on the card needed. (If several players own the character, the one it's assigned to gets it.)
- NPCs and characters whose players are logged out: the GM rolls them immediately, without a dialog.
- Self roll mode: the GM rolls everyone, since players can't roll a self-roll card.

Macros, tiles and the API are left alone. Turn it off in **Configure Settings > KG QoL > Monk's Request rolls for you**.

**One open roll per card row.** If a row's roll dialog is already open (on the player's screen or anyone else's) and someone clicks that row's dice on the card, the open dialog closes and the clicker gets a fresh one. The GM's Roll All and Roll NPCs close any open dialogs for the rows they roll. So a forgotten dialog can never overwrite a newer result.

**Tool checks work on dnd5e 5.x.** Monk's TokenBar 13.02 hands dnd5e the tool item where it expects the tool's key, so a tool request (Thieves' Tools, say) failed with "An unknown error occured". KG QoL rolls tool requests the way dnd5e's own tool item does, with Monk's dialog and card settings. Every other request is Monk's own code.

## Ignore game controllers

Foundry checks connected game controllers 10 times a second and turns any held stick or button into key presses. Headsets, USB sound cards and stream decks often show up as controllers through their volume or media buttons, and one stuck that way floods the game with fake key presses (a live capture showed about 39 a second, each running dnd5e's keyboard handling).

With **Configure Settings > KG QoL > Ignore game controllers** on (the default, set per device), Foundry sees no controllers at all. Turn it off, and reload, only on a device where you really play with a controller.

## Volumetric templates always on

With Levels - Volumetric Templates active, every load the GM's client turns **Enable Volumetric Templates by default** on and sets **Volume Percentage** to 1 if they've changed, and every client switches the volumetric template toggle on if it's off.

Monk's own code still sends the requests; KG QoL only changes the windows. Checked against Monk's TokenBar 13.02.

## Monk's TokenBar settings (applied once)

KG's Monk's TokenBar settings are written once per world (by the GM, on the first load with this version) and once per device (each person's own token bar options). After that anyone may change them; they are only written again when KG QoL ships a newer set. The token bar's collapsed state and its position on screen are never touched.

## Group checks on Monk's TokenBar: leader with help

Every Monk's TokenBar roll request with a DC and two or more rollers gets a group result on its card. It works for skills, saving throws and ability checks.

- The roller with the best modifier for the check leads. Their roll is the result.
- Every other roller tries against the same DC. Each success adds 1 to the leader's total; each failure takes 1 away.
- The group succeeds if the adjusted total meets the DC.

Example: four roll against DC 16. The leader rolls 14, two helpers beat 16 and one misses: 14 + 2 - 1 = 15, so the group fails.

The GM can pick another leader from the card. Rerolls and Tenacity changes are counted as they happen. Players see the result once the rolls are public or revealed, and the DC only when Monk's shows it.

The Polyglot patch that was here (1.4.0 to 1.7.0) only mattered with Flash Rolls group rolls and has been removed.

## Epic group rolls from Flash: passing the lead

When the GM runs a Flash group roll in Epic Rolls with Flash's "Leader with help" mode, the best bonus leads and everyone else waits until the leader has rolled. The leader's card has a **Pass lead** button, seen by the actor's owner and the GM. Use it when the best bonus is not the best choice, for example a character who rolls at disadvantage in sunlight.

- The lead goes to the next best bonus (the same order Flash uses, first on a tie). The new leader can pass too.
- The one who passed shows "Passed lead" and rolls as a helper once the new leader has rolled.
- The button goes away once the leader starts rolling, and when nobody else is left to lead.
- The chat card scores the new leader. Every client sees the change at once.

This applies to KG's Epic group rolls only. Flash's own card ("Roll normally") and KG Realms skill challenges still pick the best bonus.

## Tenacity resets after a player's rest (Tenacity patch)

**The problem.** Tenacity's Motes never reset on a long rest requested through Rest Recovery or a KG Realms camp.

1. Rest Recovery's `promptRest` (which KG Realms camps use) posts a dnd5e rest request card. Each player clicks it, so the rest runs on that player's client. The same is true of a player resting from their own sheet.
2. `dnd5e.restCompleted` fires only on the client that ran the rest.
3. Tenacity (1.2.4) resets Motes from that hook, but only on the GM's client, so it does nothing.

**The patch.** When a rest completes on a player's client, KG QoL tells the active GM, whose client runs Tenacity's own rest handler for that character. Tenacity's Reset On setting, Inspiration conversion and its chat line apply as normal. A rest the GM runs is left to Tenacity. If Tenacity's handler can't be found, it logs a warning and does nothing.

**On moving to Foundry 14:** Tenacity 1.3.0 and later need Foundry 14 (1.5.1 also needs dnd5e 6.0). Check the latest release; if a player's rest resets Motes without this patch, remove it.

## Broken effect origins (Chris's Premades crash)

**The problem.** Every active effect has an `origin`: the UUID of what it came from. Some imports (DDB Importer, scene-packer, copying an actor out of a token) leave origins pointing at a token actor that doesn't match, like `Scene.x.Token.y.Actor.z.Item.w`. Looking that up throws an error instead of returning nothing. Chris's Premades (1.5.51) looks up every combatant's effect origins on each turn change and doesn't catch that error, so one bad effect stops all of its turn automation. Moonbeam, auras and similar spells silently do nothing. The console shows `Actor is not a valid embedded Document within the Token Document` from CPR's `combat.js`.

**The fix.** Only origins whose lookup throws are touched:

- An effect on an item (a passive effect like Magic Resistance) gets its origin pointed back at that item.
- An effect on the actor itself gets its origin cleared, since whatever it pointed at can't be found.

It runs when the world loads (active GM: every world actor plus the items and effects unlinked tokens own), and whenever an actor, item or token is created by you. Each repair is logged to the console, and the GM gets a notification after a load-time sweep that fixed something. Turn it off in **Configure Settings > KG QoL > Repair broken effect origins**.

It doesn't fix compendium contents. If a compendium actor has bad origins, every fresh copy gets repaired as it's created, but the compendium copy stays broken until you re-export a repaired world actor.

## One-click Battle Master maneuvers (Chris's Premades)

**The problem.** Chris's Premades 2.x offers every maneuver through one **Maneuvers** row in the damage roll's Optional Bonus window. You open the row, scroll, find the maneuver in a search box, then tick the row yourself, because picking a maneuver doesn't tick it (and ticking first gets unticked).

**The fix.** Each maneuver gets its own row, such as **Trip Attack 1d8**. One tick adds the superiority die to the damage, and the die is spent when the maneuver fires. With no dice left, a maneuver can't be picked (greyed out, or not offered at all), and using one from the sheet spends a die too. If Superiority Dice is deleted and added again, the maneuvers' cost moves to the new item. The grouped Maneuvers row is hidden. Nothing limits you to one maneuver per hit beyond having the dice.

This is done by changing each maneuver's Chris's Premades settings on the actor: its attack rider gets no tag, the superiority die as its bonus, and a 1 die cost. The Superiority Dice row's owned tag is renamed `maneuver-off`. On world load, the active GM changes every world actor. Maneuvers you add (or that a Chris's Premades update rewrites) are changed when they arrive. Compendiums are left alone. Turn it off in **Configure Settings > KG QoL > One-click Battle Master maneuvers** to put the grouped row back on every actor.
## Moved to KG UI

The chat card styling (dark chat cards, calmer roll colors, result-colored borders) and the sidebar options (never collapse, width, hidden tabs) that KG QoL had from 1.5.0 to 1.6.3 are now in the **KG UI** module. KG UI copies their settings over the first time it loads, so install it alongside this version.

## Flash Token Bar 5e: movement and clicks

From Keisei Companion (1.11.0). With Flash Token Bar 5e active:

- **Movement buttons** (GM): a small rail beside Flash's bar with Free movement, No movement and Combat turn only. With Monk's TokenBar active they set Monk's own movement, so there is one movement rule whichever bar you use. Without Monk's, KG QoL stops players' tokens itself (the GM always can move), switches to Combat turn when combat starts, and back to **Movement after combat** when it ends. Turn the rail off in **Configure Settings > KG QoL > Flash Token Bar: movement buttons**.
- **Alt+click goes to the token** (per player, 1.12.24): Alt+click a portrait to go to that token. On another level (Foundry 14) that level comes into view with the token selected and centred; on this level the map pans to it. Alt+Shift+click keeps the other picks. Someone riding in a party token, with no token of their own, goes to the party token (1.12.38). A plain click only picks; double-click opens the sheet (Flash's own).
- **One pick at a time** (per player): a plain click on a portrait picks only that one; shift-click adds.
- **Bar fits, with a pull tab** (1.12.23 to 1.12.24, per player): Flash scrolled its horizontal bar past 40% of the window width and its vertical list past 60% of the window height, so 6 or 7 tokens already scrolled. The bar now fits its tokens, and the tab in the bar's lower right corner sizes it by dragging: the width of the horizontal bar, the height of the vertical list. The tab follows the pointer whether the bar floats, is centred or is docked. Double-click the tab to fit the tokens again.
## Flash Token Bar 5e: trimmed to what the table uses

From 1.12.0, with Flash Token Bar 5e active (turn off in **Configure Settings > KG QoL > Flash Token Bar: trim to what the table uses**). Flash's own files are not changed, so updating Flash keeps all of this.

- **Removed** (forced every load, hidden from Flash's settings, and read as forced even if changed): template options, other options, activity chat cards (dnd5e's own cards are used), auto block movement in combat (KG QoL's movement rule does it), token vision on hover, and roll ownership and consumption (no GM targets, no template for players, the consumption dialog never skipped).
- **Removed bar icons, and what they did:** filter actors, select all, toggle targets, teleport, transformation, place tokens, create group, toggle movement, heal selected, kill selected, open sheets. A macro or module asking Flash for one of them gets a notice instead.
- **Group rolls and roll requests:** set to the table's settings on every world load (group rolls in one message, Leader with help, Tidy group rolls intercepted, group DC and result shown to players, NPC rolls hidden, NPC names not concealed, group calculation for saves; and the live roll request settings of 2026-11-22). They can be changed during a session and come back on the next load.
