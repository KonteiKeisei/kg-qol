// Broken active effect origins crash Chris's Premades' combat handler.
//
// An effect's `origin` is the UUID of what it came from. Imports (DDB Importer, scene-packer, copying
// an actor out of a token) can leave origins pointing at a token actor that no longer matches, e.g.
// `Scene.x.Token.y.Actor.z.Item.w`. Looking that up with fromUuidSync throws instead of returning
// null. CPR (1.5.51) looks up every combatant's effect origins on each turn change without catching
// that, so one bad effect stops all of CPR's turn automation (Moonbeam, auras, and so on) with no
// visible error.
//
// Repair, run by the user who created the document (and a full sweep by the active GM on ready):
// - An effect on an item (a passive / transfer effect) gets its origin pointed back at that item.
// - An effect on the actor itself gets its origin cleared, since what it pointed at can't be found.
// Only origins whose lookup throws are touched. An origin that just resolves to nothing is left alone.

const MODULE_ID = "kg-qol";

/** True when looking the UUID up throws, the way CPR's lookup does. */
function lookupThrows(uuid, strict = true) {
  try { fromUuidSync(uuid, { strict }); return false; }
  catch { return true; }
}

const enabled = () => game.settings.get(MODULE_ID, "repairEffectOrigins");

/** Repair the transfer effects on one owned item. Returns a log line per fixed effect. */
async function repairItem(item) {
  // A compendium-embedded origin also throws with strict lookups (CPR's default), and for an item's own
  // effect the item is always the right origin, so strict is used here.
  if (lookupThrows(item.uuid)) return [];
  const updates = item.effects
    .filter((e) => e.origin && (e.origin !== item.uuid) && lookupThrows(e.origin))
    .map((e) => ({ _id: e.id, origin: item.uuid }));
  if (!updates.length) return [];
  await item.updateEmbeddedDocuments("ActiveEffect", updates);
  return updates.map((u) => `${item.actor?.name}: ${item.name} / ${item.effects.get(u._id)?.name} -> own item`);
}

/** Repair the actor's own effects. Only origins that are genuinely unresolvable (not compendium ones). */
async function repairActorEffects(actor, effects) {
  const updates = effects
    .filter((e) => e.origin && lookupThrows(e.origin, false))
    .map((e) => ({ _id: e.id, origin: null }));
  if (!updates.length) return [];
  await actor.updateEmbeddedDocuments("ActiveEffect", updates);
  return updates.map((u) => `${actor.name}: ${actor.effects.get(u._id)?.name} -> origin cleared`);
}

/**
 * Repair an actor. For an unlinked token's actor, pass only the items and effects its delta owns, so
 * items that come from the base actor aren't copied into the delta.
 */
async function repairActor(actor, { items = actor.items, effects = actor.effects } = {}) {
  const fixed = [];
  try {
    for (const item of items) fixed.push(...await repairItem(item));
    fixed.push(...await repairActorEffects(actor, effects));
  } catch (err) {
    console.error(`${MODULE_ID} | Effect origin repair failed for ${actor?.name}`, err);
  }
  return fixed;
}

/** The items and effects an unlinked token owns itself (its delta), as live synthetic-actor documents. */
function deltaParts(token) {
  const actor = token.actor;
  if (!actor || token.actorLink) return null;
  const items = (token.delta?.items ?? []).map((i) => actor.items.get(i.id)).filter(Boolean);
  const effects = (token.delta?.effects ?? []).map((e) => actor.effects.get(e.id)).filter(Boolean);
  return { actor, items, effects };
}

function report(fixed, where) {
  if (!fixed.length) return;
  console.log(`${MODULE_ID} | Repaired ${fixed.length} broken effect origin(s) ${where}:\n  ${fixed.join("\n  ")}`);
}

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "repairEffectOrigins", {
    name: "Repair broken effect origins",
    hint: "Fixes active effects whose origin points at a token actor that can't be looked up (left by some imports). Those crash Chris's Premades' turn automation, so spells like Moonbeam silently do nothing. Runs on world load (GM) and whenever an actor, item or token is created. Repairs are logged to the console.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
});

Hooks.once("ready", async () => {
  if (!enabled() || game.users.activeGM !== game.user) return;
  const fixed = [];
  for (const actor of game.actors) fixed.push(...await repairActor(actor));
  for (const scene of game.scenes) {
    for (const token of scene.tokens) {
      const parts = deltaParts(token);
      if (parts && (parts.items.length || parts.effects.length)) fixed.push(...await repairActor(parts.actor, parts));
    }
  }
  report(fixed, "on world load");
  if (fixed.length) ui.notifications.info(`KG QoL repaired ${fixed.length} broken effect origin(s). Details are in the console (F12).`);
});

Hooks.on("createActor", async (actor, options, userId) => {
  if (userId !== game.user.id || !enabled()) return;
  report(await repairActor(actor), `on new actor ${actor.name}`);
});

Hooks.on("createItem", async (item, options, userId) => {
  // Items created along with a new actor don't fire this; createActor covers them.
  if (userId !== game.user.id || !enabled() || !(item.parent instanceof Actor)) return;
  try { report(await repairItem(item), `on new item ${item.name}`); }
  catch (err) { console.error(`${MODULE_ID} | Effect origin repair failed for ${item.name}`, err); }
});

Hooks.on("createToken", async (token, options, userId) => {
  if (userId !== game.user.id || !enabled()) return;
  const parts = deltaParts(token);
  if (parts && (parts.items.length || parts.effects.length)) report(await repairActor(parts.actor, parts), `on new token ${token.name}`);
});
