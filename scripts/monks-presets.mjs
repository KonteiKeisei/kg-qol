// Monk's TokenBar house settings, applied once per world and once per device.
//
// "Soft force": the first time a world loads with this version of the preset, the active GM's client
// writes the world values; the first time each person's client loads it, their client values are
// written. After that anyone may change them; they are only written again when PRESET_VERSION goes up.
// Left out on purpose: "tokenbar-collapsed" (a player's own UI state) and Monk's per-user flags such as
// the token bar's screen position.

const MODULE_ID = "kg-qol";
const MONKS = "monks-tokenbar";
const PRESET_VERSION = 1;

const WORLD = {
  "allow-player": true,
  "show-movement": true,
  "show-undefined": false,
  "show-offline": true,
  "include-actor": true,
  "filter-duplicates": true,
  "use-party": false,
  "minimum-ownership": "OWNER",
  "dblclick-action": "sheet",
  "show-resource-bars": false,
  "token-pictures": "actor",
  "show-disable-panning-option": false,
  "notify-on-change": true,
  "change-to-combat": true,
  "free-npc-combat": true,
  "free-vehicle-combat": true,
  "allow-after-movement": false,
  "movement-after-combat": "none",
  "show-on-tracker": true,
  "send-levelup-whisper": false,
  "show-xp-dialog": false,
  "hide-combatants": false,
  "npc-xp-sharing": false,
  "divide-xp": "equal-split",
  "gold-formula": "Math.round(0.6 * 10 * (10 ** (0.15 * ({{ actor.system.details.cr}} ?? 0))))",
  "auto-gold-cr": false,
  "show-lootable-menu": true,
  "only-use-defeated": false,
  "loot-image": "icons/svg/chest.svg",
  "loot-sheet": "none",
  "loot-entity": "root",
  "loot-name": "Loot {{#}}",
  "create-canvas-object": true,
  "open-loot": "none",
  "allow-roll": false,
  "gm-sound": true,
  "add-advantage-buttons": true,
  "delete-after-grab": false,
  "capture-savingthrows": false,
  "movement": "free",
  "debug": false,
  "stats": [
    { stat: "attributes.ac.value", icon: "fa-shield-alt", id: "2v5o0xIXkHrRkBHT", color: "#f0f0f0" },
    { stat: "skills.prc.passive", icon: "fa-eye", id: "k3PSNbp6ckotBEgE", color: "#f0f0f0" },
    { stat: "@attributes.spell.dc", icon: "fa-magic-wand-sparkles", id: "tCzFwUT3zuxI89xj", color: "#f0f0f0" }
  ]
};

const CLIENT = {
  "disable-tokenbar": false,
  "show-vertical": "false",
  "token-size": 50,
  "resolution-size": 50,
  "show-inspiration": false,
  "request-roll-sound-file": "modules/monks-tokenbar/sounds/RollRequestAlert.ogg",
  "bypass-roll-dialog": false,
  "allow-fade": false
};

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "monksPresetWorld", { scope: "world", config: false, type: Number, default: 0 });
  game.settings.register(MODULE_ID, "monksPresetClient", { scope: "client", config: false, type: Number, default: 0 });
});

/** Write each value that differs from the current one. Returns the keys changed. */
async function apply(values) {
  const changed = [];
  for (const [key, value] of Object.entries(values)) {
    if (!game.settings.settings.has(`${MONKS}.${key}`)) continue;
    let current;
    try { current = game.settings.get(MONKS, key); } catch { current = undefined; }
    if (JSON.stringify(current) === JSON.stringify(value)) continue;
    try {
      await game.settings.set(MONKS, key, foundry.utils.deepClone(value));
      changed.push(key);
    } catch (err) {
      // Some of Monk's onChange handlers refresh a token bar that isn't drawn yet and throw after the
      // value is saved. Only warn if the value really didn't change.
      let saved;
      try { saved = game.settings.get(MONKS, key); } catch { saved = undefined; }
      if (JSON.stringify(saved) === JSON.stringify(value)) changed.push(key);
      else console.warn(`${MODULE_ID} | Could not set Monk's TokenBar setting "${key}".`, err);
    }
  }
  return changed;
}

Hooks.once("ready", async () => {
  if (!game.modules.get(MONKS)?.active) return;

  // activeGM can still be unset while "ready" runs; with no other GM marked active, this GM writes.
  const writer = game.users.activeGM ?? (game.user.isGM ? game.user : null);
  if (game.user.isGM && writer?.id === game.user.id
      && game.settings.get(MODULE_ID, "monksPresetWorld") < PRESET_VERSION) {
    const changed = await apply(WORLD);
    await game.settings.set(MODULE_ID, "monksPresetWorld", PRESET_VERSION);
    if (changed.length) {
      console.log(`${MODULE_ID} | Applied KG's Monk's TokenBar world settings:`, changed);
      ui.notifications.info(`KG QoL set ${changed.length} Monk's TokenBar world setting${changed.length === 1 ? "" : "s"} to the KG defaults.`);
    }
  }

  if (game.settings.get(MODULE_ID, "monksPresetClient") < PRESET_VERSION) {
    const changed = await apply(CLIENT);
    await game.settings.set(MODULE_ID, "monksPresetClient", PRESET_VERSION);
    if (changed.length) console.log(`${MODULE_ID} | Applied KG's Monk's TokenBar client settings:`, changed);
  }
});
