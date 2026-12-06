// One-click Battle Master maneuvers (Chris's Premades 2.x on Coven's Automation Toolkit).
//
// CPR groups maneuvers under one "Maneuvers" optional damage bonus: an activity on Superiority Dice whose
// attackRider config owns the tag "maneuver", adds the superiority die and spends it. Each maneuver's activity
// carries the tag and no cost of its own, and is offered as a choice in a searchable box under that row.
// Picking one never ticks the row, so using a maneuver takes expand, scroll, search, pick, tick.
//
// Ungrouped, each maneuver is its own row: it adds the die itself (bonus + "use activity costs") and spends
// one die when it fires (an itemUses cost on the dice item, which CAT's rider roll consumes). The grouped row
// is hidden by renaming the tag it owns, so it finds no choices. Nothing then limits one maneuver per hit,
// beyond having the dice.
//
// Data: activity.flags.cat.genericConfig["chris-premades"].attackRider = {tag, ownsTag, bonus, useActivityCosts}.
// The active GM sweeps world actors on load and when the setting changes; whoever creates or updates an
// item or actor fixes that actor. Switching the setting off puts the grouped row back.

const MODULE_ID = "kg-qol";
const SETTING = "oneClickManeuvers";
const TAG = "maneuver";
const OFF = "maneuver-off";
const DIE = "@flags.chris-premades.superiorityDie";
const CFG = "flags.cat.genericConfig.chris-premades.attackRider";

const enabled = () => game.settings.get(MODULE_ID, SETTING);
const riderConfig = (activity) => activity.flags?.cat?.genericConfig?.["chris-premades"]?.attackRider ?? {};
const isRider = (activity) => (activity.flags?.cat?.macros?.roll ?? []).some((m) => m.identifier === "attackRider");

function riders(actor) {
  return actor.items.contents.flatMap((item) => (item.system.activities?.contents ?? [])
    .filter(isRider)
    .map((activity) => ({ item, activity, cfg: riderConfig(activity) })));
}

/** The grouped-row activity (grouped or already hidden) and the dice it spends. Most dice wins if there are several. */
function findOwner(list) {
  const owners = list.filter((r) => [TAG, OFF].includes(r.cfg.ownsTag));
  if (!owners.length) return null;
  const owner = owners.sort((a, b) => (b.item.system.uses?.max ?? 0) - (a.item.system.uses?.max ?? 0))[0];
  const spend = owner.activity.consumption?.targets?.find((t) => t.type === "itemUses");
  return {
    ...owner,
    diceId: spend?.target || owner.item.id,
    cost: String(spend?.value || "1"),
    bonus: owner.cfg.bonus || DIE
  };
}

const spendsDice = (activity, diceId) => (activity.consumption?.targets ?? []).some((t) => t.type === "itemUses" && t.target === diceId);

/** An itemUses cost pointing at an item the actor no longer has (Superiority Dice deleted and re-added). */
const isDangling = (actor, t) => (t.type === "itemUses") && t.target && !actor.items.has(t.target);
const hasDangling = (actor, activity) => (activity.consumption?.targets ?? []).some((t) => isDangling(actor, t));

/** Already ungrouped by us: no tag, the owner's die as bonus, and a dice cost (current or orphaned). */
const isUngrouped = (actor, r, owner) => (r.cfg.tag === "") && (r.cfg.bonus === owner.bonus)
  && (spendsDice(r.activity, owner.diceId) || hasDangling(actor, r.activity));

/** Item update data, keyed by item id, merged so each item is written once. */
function addUpdate(updates, item, activity, data) {
  const entry = updates.get(item.id) ?? {};
  for (const [key, value] of Object.entries(data)) entry[`system.activities.${activity.id}.${key}`] = value;
  updates.set(item.id, entry);
}

function ungroupUpdates(actor) {
  const list = riders(actor);
  const owner = findOwner(list);
  const updates = new Map();
  if (!owner) return updates;
  const maneuvers = list.filter((r) => r !== owner && r.cfg.tag === TAG);
  for (const { item, activity } of maneuvers) {
    const data = { [`${CFG}.tag`]: "", [`${CFG}.bonus`]: owner.bonus, [`${CFG}.useActivityCosts`]: true };
    if (!spendsDice(activity, owner.diceId)) {
      const targets = activity.toObject().consumption?.targets ?? [];
      data["consumption.targets"] = [...targets, { type: "itemUses", target: owner.diceId, value: owner.cost, scaling: { mode: "", formula: "" } }];
    }
    addUpdate(updates, item, activity, data);
  }
  // Point orphaned dice costs at the current dice item.
  for (const { item, activity } of list.filter((r) => r !== owner && isUngrouped(actor, r, owner) && hasDangling(actor, r.activity))) {
    const targets = (activity.toObject().consumption?.targets ?? []).map((t) => isDangling(actor, t) ? { ...t, target: owner.diceId } : t);
    addUpdate(updates, item, activity, { "consumption.targets": targets });
  }
  if (owner.cfg.ownsTag === TAG) addUpdate(updates, owner.item, owner.activity, { [`${CFG}.ownsTag`]: OFF });
  return updates;
}

function regroupUpdates(actor) {
  const list = riders(actor);
  const owner = findOwner(list);
  const updates = new Map();
  if (!owner || owner.cfg.ownsTag !== OFF) return updates;
  const maneuvers = list.filter((r) => r !== owner && isUngrouped(actor, r, owner));
  for (const { item, activity } of maneuvers) {
    const targets = (activity.toObject().consumption?.targets ?? [])
      .filter((t) => !(t.type === "itemUses" && t.target === owner.diceId) && !isDangling(actor, t));
    addUpdate(updates, item, activity, { [`${CFG}.tag`]: TAG, [`${CFG}.bonus`]: "", [`${CFG}.useActivityCosts`]: false, "consumption.targets": targets });
  }
  addUpdate(updates, owner.item, owner.activity, { [`${CFG}.ownsTag`]: TAG });
  return updates;
}

/** Ungroup (or regroup) one actor. Returns how many items were written. */
async function fixActor(actor, { regroup = false } = {}) {
  if (!actor?.items || !actor.isOwner) return 0;
  const updates = regroup ? regroupUpdates(actor) : ungroupUpdates(actor);
  if (!updates.size) return 0;
  try {
    await actor.updateEmbeddedDocuments("Item", [...updates].map(([_id, data]) => ({ _id, ...data })));
    console.log(`${MODULE_ID} | ${regroup ? "Regrouped" : "Ungrouped"} maneuvers on ${actor.name} (${updates.size} item(s)).`);
    return updates.size;
  } catch (err) {
    console.error(`${MODULE_ID} | One-click maneuvers failed for ${actor.name}`, err);
    return 0;
  }
}

async function sweep({ regroup = false } = {}) {
  if (game.users.activeGM !== game.user) return;
  let actors = 0;
  for (const actor of game.actors) if (await fixActor(actor, { regroup })) actors++;
  if (actors) ui.notifications.info(`KG QoL: ${regroup ? "regrouped" : "made one-click"} Battle Master maneuvers on ${actors} actor(s).`);
}

// Several items arrive at once (a level-up, a CPR automation update), so wait for them to settle.
const pending = new Map();
function schedule(actor) {
  if (!actor || !(actor instanceof Actor)) return;
  clearTimeout(pending.get(actor.uuid));
  pending.set(actor.uuid, setTimeout(() => {
    pending.delete(actor.uuid);
    if (enabled()) fixActor(actor);
  }, 250));
}

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: "One-click Battle Master maneuvers",
    hint: "Chris's Premades offers maneuvers as one \"Maneuvers\" damage bonus with a search box, and picking one doesn't tick it. On: each maneuver is its own row that adds and spends a superiority die with one click. Applied to every actor on world load and to maneuvers as they're added. Nothing limits one maneuver per hit beyond the dice. Off puts the grouped row back.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: (value) => sweep({ regroup: !value })
  });
});

Hooks.once("ready", () => {
  if (enabled()) sweep();
});

Hooks.on("createActor", (actor, options, userId) => {
  if (userId === game.user.id && enabled()) schedule(actor);
});

Hooks.on("createItem", (item, options, userId) => {
  if (userId === game.user.id && enabled()) schedule(item.parent);
});

Hooks.on("updateItem", (item, changes, options, userId) => {
  if (userId !== game.user.id || !enabled() || !changes.system?.activities) return;
  schedule(item.parent);
});
