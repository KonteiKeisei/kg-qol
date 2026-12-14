// Flash Token Bar 5e (flash-rolls-5e), trimmed to what the table uses (1.12.0). Flash's files are not
// touched: an update to Flash keeps all of this.
//
// Removed (forced every load, hidden from Flash's settings, and read as forced even if changed):
//  - Template options: no template removal, no template auto-targeting.
//  - Other options: no macro folder, notifications as normal.
//  - Activity chat cards: dnd5e's own cards (no compact cards, tags, labelled or retro-advantage buttons).
//  - Auto block movement in combat: off. Movement is KG QoL's rule (flash-movement.mjs), which
//    follows Monk's TokenBar when it is active and goes to Combat turn when combat starts.
//  - Token vision on hover: off.
//  - Roll ownership and consumption: GM targets not used, no template placed for players, the
//    consumption dialog never skipped, so these change nothing.
//  - Bar icons and what they do: filter actors, select all, toggle targets, teleport, transformation,
//    place tokens, create group, toggle movement, heal selected, kill selected, open sheets.
// Group rolls: the table's settings, set on every world load (they can be changed in a session and
// come back next load).
// Checked against Flash Token Bar 5e 1.30.9.

const MODULE_ID = "kg-qol";
const FLASH = "flash-rolls-5e";

/** Forced and hidden: Flash's setting tag -> [value, its key in Flash's settings form]. */
const HARD = {
  "remove-template": [false, "removeTemplate"],
  "template-removal-timeout": [5, "templateRemovalTimeout"],
  "template-auto-target": [3, "templateAutoTarget"],
  "add-macros-to-folder": [false, "addMacrosToFolder"],
  "disable-notifications": [false, "disableNotifications"],
  "retro-advantage-buttons": [false, "retroAdvantageButtons"],
  "auto-block-movement-in-combat": [false, "autoBlockMovementInCombat"],
  "show-token-vision-on-hover": [false, "showTokenVisionOnHover"],
  "use-gm-target-tokens": [false, "useGMTargetTokens"],
  "place-template-for-player": [false, "placeTemplateForPlayer"],
  "consumption-config": [4, "consumptionConfigMode"]
};
/** The same, for settings each client keeps for itself. */
const HARD_CLIENT = {
  "compact-activity-cards": [false, "compactActivityCards"],
  "collapse-card-tags": [false, "collapseCardTags"],
  "labeled-card-buttons": [false, "labeledCardButtons"]
};
/** Group rolls: set on each world load, changeable in between. */
const GROUP = {
  "group-roll-enabled": true,
  "group-roll-result-mode": 3, // Leader with help
  "intercept-tidy-sheets-group-rolls": true,
  "show-group-dc-to-players": true,
  "show-group-result-to-players": true,
  "group-roll-npc-hidden": true,
  "conceal-npc-names": false,
  "group-calculation-for-saves": true,
  // Roll requests: the table's live settings (2026-11-22), the same way.
  "roll-interception-on": false,
  "show-offline-notifications": false,
  "roll-pacing-delay": 400,
  "show-request-prompt": true,
  "show-npc-request-prompt": true,
  "initiate-combat-on-request": false,
  "auto-request-initiative-on-combatant": false,
  "use-condensed-roll-message": true,
  "remove-save-msg-after-roll": true,
  "fast-forward-chat-msg-roll": true,
  "public-player-roll-messages": true,
  // Only actors with a token on the scene (1.12.1: KG Realms/Cities 0.98.0-0.98.1 / 0.17.6-0.17.7
  // could leave it saved off, which listed every actor and group in the world on every scene).
  "show-only-pcs-with-token": true
};
/** Bar icons removed, with what they did. */
const ICONS = ["filter-actors", "select-all", "toggle-targets", "teleport-tokens", "transform", "place-tokens", "group-selected", "movement", "heal-all", "kill-all", "open-sheets"];
const API = ["filterActors", "selectAllActors", "toggleTargets", "teleportTokens", "transformActors", "revertTransformation", "placeTokens", "groupSelected", "toggleMovement", "healAll", "killAll", "openSheets"];
/** Whole fieldsets of Flash's settings form that go (found by one of their inputs). */
const FIELDSETS = ["removeTemplate", "addMacrosToFolder", "compactActivityCards", "useGMTargetTokens"];

const flashOn = () => !!game.modules.get(FLASH)?.active;
let rawGet = null; // game.settings.get before the wrap: the stored values
const read = (namespace, key) => { try { return (rawGet ?? game.settings.get).call(game.settings, namespace, key); } catch { return undefined; } };
// The switch needs a reload to change, so it is read once. Reading it on every one of Flash's setting
// reads doubled the cost of each lookup (1.12.33).
let trimCache;
const trimOn = () => {
  if (trimCache !== undefined) return trimCache;
  const value = read(MODULE_ID, "flashTrim");
  if (typeof value === "boolean") trimCache = value; // only a real answer is kept, never a failed read
  return value !== false;
};
const trimLayout = (layout) => {
  if (!layout || typeof layout !== "object") return layout;
  const out = foundry.utils.deepClone(layout);
  for (const kind of ["actorActions", "moduleActions"]) for (const icon of out[kind] ?? []) if (ICONS.includes(icon.id)) icon.enabled = false;
  return out;
};

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "flashTrim", {
    name: "Flash Token Bar: trim to what the table uses",
    hint: "Removes Flash Token Bar 5e's template options, activity chat cards, movement blocking, token vision on hover, roll ownership and consumption, and the bar's teleport, transformation, place, group, movement, heal, kill, sheets, targets, select all and filter icons. Group rolls are set to the table's settings on each world load. Flash's files are not changed. Reload to apply.",
    scope: "world", config: true, type: Boolean, default: true, requiresReload: true
  });
  if (!flashOn()) return;
  // Read as forced wherever Flash asks, even before the stored value is corrected.
  const get = rawGet = game.settings.get;
  game.settings.get = function (namespace, key, ...rest) {
    if (namespace === FLASH && trimOn()) {
      if (key in HARD) return HARD[key][0];
      if (key in HARD_CLIENT) return HARD_CLIENT[key][0];
      if (key === "menu-icons-layout") return trimLayout(get.call(this, namespace, key, ...rest));
    }
    return get.call(this, namespace, key, ...rest);
  };
});

Hooks.once("ready", async () => {
  if (!flashOn() || !trimOn()) return;
  const raw = (key) => read(FLASH, key);
  const set = async (key, value) => {
    if (!game.settings.settings.has(`${FLASH}.${key}`)) return;
    try { await game.settings.set(FLASH, key, value); } catch (err) { console.warn(`${MODULE_ID} | Flash setting ${key}:`, err); }
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // Each client's own: the activity card settings.
  for (const [key, [value]] of Object.entries(HARD_CLIENT)) if (!same(raw(key), value)) await set(key, value);
  // The world's: one GM writes them.
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  for (const [key, [value]] of Object.entries(HARD)) if (!same(raw(key), value)) await set(key, value);
  for (const [key, value] of Object.entries(GROUP)) if (!same(raw(key), value)) await set(key, value);
  const layout = raw("menu-icons-layout"), trimmed = trimLayout(layout);
  if (layout && !same(layout, trimmed)) await set("menu-icons-layout", trimmed);
});

// What the removed icons did: refused, wherever it is asked for (a macro, another module).
Hooks.once("flash-rolls-5e.ready", () => {
  if (!trimOn()) return;
  const api = game.modules.get(FLASH)?.api ?? globalThis.FlashAPI;
  for (const name of API) if (typeof api?.[name] === "function") {
    api[name] = () => ui.notifications.info("KG QoL: that Flash Token Bar feature is turned off for this table.");
  }
});

// Flash's settings window: the removed rows, fieldsets and icons are hidden (not removed, so its
// own Save still finds every field and writes nothing odd).
Hooks.on("renderApplicationV2", (app, element) => {
  if (app?.id !== "flash-rolls-settings" || !trimOn()) return;
  const root = element instanceof HTMLElement ? element : app.element;
  if (!root) return;
  const hide = (el) => { if (el) { el.hidden = true; el.style.display = "none"; el.classList.add("kgq-flash-hidden"); } };
  for (const name of FIELDSETS) hide(root.querySelector(`[name="${name}"]`)?.closest("fieldset"));
  for (const [, name] of [...Object.values(HARD), ...Object.values(HARD_CLIENT)]) hide(root.querySelector(`[name="${name}"]`)?.closest(".form-group"));
  for (const id of ICONS) hide(root.querySelector(`[data-icon-id="${id}"]`));
  // A fieldset whose rows are all hidden goes too.
  for (const fs of root.querySelectorAll("fieldset")) if (![...fs.querySelectorAll(".form-group")].some((g) => !g.hidden)) hide(fs);
});
