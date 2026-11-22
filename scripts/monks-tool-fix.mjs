// Monk's TokenBar tool requests on dnd5e 5.x: fixes "key.split is not a function".
//
// For a tool request Monk's DnD5eRolls.roll calls item.rollToolCheck({ tool: item, ... }). dnd5e's
// Item#rollToolCheck spreads that over its own config, so the tool key (e.g. "thief") is replaced by
// the Item itself, and Actor#rollToolCheck's keyLabel(config.tool) throws. Monk's also passes the dialog
// and message config as extra arguments Item#rollToolCheck doesn't take, so the roll posted its own
// chat message instead of only Monk's card.
// Here a tool request calls Actor#rollToolCheck the way dnd5e's item does, with the tool's key, and with
// Monk's dialog and message config. Every other request goes to Monk's own code unchanged.
// Importing Monk's module file by the same URL returns the same module, so this patches the class it uses.
// Checked against Monk's TokenBar 13.02 and dnd5e 5.3.3.

const MODULE_ID = "kg-qol";

Hooks.once("setup", async () => {
  if (game.system.id !== "dnd5e" || !game.modules.get("monks-tokenbar")?.active) return;
  let DnD5eRolls, i18n;
  try {
    ({ DnD5eRolls } = await import(foundry.utils.getRoute("modules/monks-tokenbar/systems/dnd5e-rolls.js")));
    ({ i18n } = await import(foundry.utils.getRoute("modules/monks-tokenbar/monks-tokenbar.js")));
  } catch (err) {
    console.warn(`${MODULE_ID} | Could not load Monk's TokenBar dnd5e rolls; tool requests left as they are.`, err);
    return;
  }
  const roll = DnD5eRolls?.prototype?.roll;
  if (typeof roll !== "function") return;
  const slug = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  DnD5eRolls.prototype.roll = function (args, callback, e) {
    const { id, actor, request, fastForward = false } = args ?? {};
    if (request?.type !== "tool" || typeof actor?.rollToolCheck !== "function") return roll.call(this, args, callback, e);
    const MTB = globalThis.MonksTokenBar;
    const toSlug = typeof MTB?.slugify === "function" ? (s) => MTB.slugify(s) : slug;
    const item = actor.items.find((i) => i.getFlag("core", "sourceId") === request.key || toSlug(i.name) === request.key);
    if (!item || item.type !== "tool") return roll.call(this, args, callback, e);
    // dnd5e reads event.target, so only a real event is passed on.
    const config = { event: e instanceof Event ? e : undefined, item, tool: item.system.type?.baseItem ?? "", ability: item.system.ability, bonus: item.system.bonus, prof: item.system.prof };
    const dialog = { configure: !fastForward };
    const message = { create: false, data: { speaker: ChatMessage.getSpeaker({ actor }) } };
    const failed = (err) => { console.error(err); return { id, error: true, msg: i18n?.("MonksTokenBar.UnknownError") ?? "Unknown error" }; };
    try {
      return actor.rollToolCheck(config, dialog, message).then((rolls) => callback(Array.isArray(rolls) && rolls.length ? rolls[0] : rolls)).catch(failed);
    } catch (err) { return failed(err); }
  };
});
