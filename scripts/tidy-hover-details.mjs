import { spellProgression } from "./tidy-spell-progression.mjs";

const sheets = new WeakMap();
const selector = [
  ".encumbrance[role=meter]", ".actor-subtitle .main-speed", ".actor-subtitle .sense",
  ".initiative .concentration", ".footer-concentration-button", ".concentration-roll-button",
  ".character-traits a.trait-class", '[data-action="roll"][data-type]',
  '[data-action="use"]', 'button[data-activity-id]', '.skill-list-item', '[data-tidy-sheet-part=ability-save-roller]'
].join(",");

Hooks.on("renderTidy5eCharacterSheetQuadrone", (app, html) => {
  const root = html instanceof HTMLElement ? html : app.element;
  const actor = app.document ?? app.actor;
  if (game.system.id !== "dnd5e" || actor?.type !== "character" || !root?.addEventListener) return;
  if (sheets.get(app)?.root === root) return;
  sheets.get(app)?.dispose();

  const controller = new AbortController();
  const options = { signal: controller.signal };
  const tooltip = game.tooltip.tooltip;
  if (!tooltip) return;
  let anchor;
  let section;
  let timer;

  function related(a, b) {
    return a instanceof Element && b instanceof Element && (a.contains(b) || b.contains(a));
  }

  function append() {
    if (!anchor || !section || !related(anchor, game.tooltip.element) ||
        !tooltip.classList.contains("active") || section.parentElement === tooltip) return;
    tooltip.querySelector(":scope > .kg-tidy-hover-details")?.remove();
    tooltip.append(section);
  }

  const observer = new MutationObserver(append);
  observer.observe(tooltip, { childList: true, attributes: true, attributeFilter: ["class"] });

  function clear() {
    clearTimeout(timer);
    if (section?.dataset.standalone && game.tooltip.element === anchor &&
        tooltip.firstElementChild === section && tooltip.childNodes.length === 1) game.tooltip.deactivate();
    section?.remove();
    anchor = section = undefined;
  }

  function show(event) {
    const target = event.target instanceof Element ? event.target.closest(selector) : null;
    if (!target || target === anchor || !root.contains(target)) return;
    clear();
    const details = getDetails(actor, target);
    if (!details) return;
    anchor = target;
    section = render(...details);
    const activeSection = section;
    append();
    const rich = target.closest("[data-reference-tooltip]") || target.matches(".encumbrance");
    timer = setTimeout(() => {
      if (section !== activeSection || !target.isConnected || section.isConnected) return;
      if (related(target, game.tooltip.element) && tooltip.classList.contains("active")) return append();
      if (tooltip.classList.contains("active") && game.tooltip.element && root.contains(game.tooltip.element) &&
          !related(target, game.tooltip.element) && game.tooltip.element.matches(":hover")) return;
      section.dataset.standalone = "true";
      game.tooltip.activate(target, { html: section });
    }, event.type === "focusin" ? 0 : rich ? 650 : 450);
  }

  function leave(event) {
    const next = event.relatedTarget;
    if (anchor && related(anchor, event.target) && !(next instanceof Node && anchor.contains(next))) clear();
  }

  root.addEventListener("mouseover", show, options);
  root.addEventListener("focusin", show, options);
  root.addEventListener("mouseout", leave, options);
  root.addEventListener("focusout", leave, options);
  sheets.set(app, {
    root,
    dispose() {
      clear();
      observer.disconnect();
      controller.abort();
    }
  });
});

Hooks.on("closeTidy5eCharacterSheetQuadrone", app => {
  sheets.get(app)?.dispose();
  sheets.delete(app);
});

function render(title, lines) {
  const section = document.createElement("section");
  section.className = "kg-tidy-hover-details";
  const heading = document.createElement("strong");
  heading.textContent = title;
  section.append(heading);
  for (const text of lines.filter(Boolean)) {
    const line = document.createElement("div");
    line.textContent = text;
    section.append(line);
  }
  return section;
}

function getDetails(actor, target) {
  if (target.matches(".encumbrance")) return carryDetails(actor);
  if (target.matches(".main-speed")) return movementDetails(actor);
  if (target.matches(".sense")) return visionDetails(actor);
  if (target.matches(".initiative .concentration, .footer-concentration-button, .concentration-roll-button")) return concentrationDetails(actor);
  if (target.matches(".trait-class")) return classDetails(actor, target);
  if (target.dataset.tidySheetPart === "ability-save-roller" && !target.dataset.ability) {
    const configured = target.parentElement.querySelector('[data-config="ability"][data-ability]')?.dataset.ability;
    const label = target.textContent.trim();
    const ability = configured ?? Object.keys(actor.system.abilities)
      .find(key => labelAbility(key) === label);
    if (ability === "concentration" || (!ability && label.startsWith(localize("DND5E.Concentration")))) {
      return concentrationDetails(actor);
    }
    if (ability) return rollDetails(actor, target, ability);
  }
  return rollDetails(actor, target);
}

const fmt = number => new Intl.NumberFormat(game.i18n.lang, { maximumFractionDigits: 2 }).format(number);
const localize = key => key ? game.i18n.localize(key) : "";
const labelAbility = key => localize(CONFIG.DND5E.abilities[key]?.label) || key;
const active = (actor, status) => actor.statuses?.has(status);
const signed = value => typeof value === "number" && value >= 0 ? "+" + value : String(value);
const contribution = (label, value) => value && value !== "0" ? label + ": " + signed(value) : "";
const movementUnit = value => localize(CONFIG.DND5E.movementUnits?.[value]?.abbreviation) || value || "";

function carryDetails(actor) {
  const e = actor.system.attributes.encumbrance;
  if (!e || !Number.isFinite(e.value)) return null;
  const unit = e.units === "Items" ? "items" : e.units || "lb";
  const lines = ["Carried: " + fmt(e.value) + " " + unit + (Number.isFinite(e.max) ? " / " + fmt(e.max) + " " + unit : "")];
  const mode = game.settings.get("dnd5e", "encumbrance");
  if (mode === "none") return ["Carry weight", [...lines, "Encumbrance penalties are disabled."]];
  const thresholds = mode === "variant" ? ["encumbered", "heavilyEncumbered", "maximum"] : ["maximum"];
  const names = { encumbered: "Encumbered", heavilyEncumbered: "Heavily encumbered", maximum: "Carrying capacity" };
  const table = CONFIG.DND5E.encumbrance.speedReduction;
  for (const key of thresholds) {
    const threshold = e.thresholds?.[key];
    if (!Number.isFinite(threshold)) continue;
    const distance = threshold - e.value;
    const cap = table?.exceedingCarryingCapacity?.[actor.system.attributes.movement.units];
    const effect = key === "maximum" && Number.isFinite(cap)
      ? "speed capped at " + cap + " " + movementUnit(actor.system.attributes.movement.units)
      : key === "maximum" ? "over capacity above this weight" : penalty(key);
    lines.push(names[key] + ": " + fmt(threshold) + " " + unit + " (" +
      (distance < 0 ? "drop " + fmt(-distance) + " " + unit : fmt(distance) + " " + unit + " available") +
      (effect ? "; " + effect : "") + ")");
  }
  return ["Carry weight", lines];

  function penalty(key) {
    const units = actor.system.attributes.movement.units;
    const reduction = table?.[key]?.[units];
    return reduction ? "speed -" + reduction + " " + movementUnit(units) : "";
  }
}

function movementDetails(actor) {
  const movement = actor.system.attributes.movement;
  if (!movement) return null;
  const unit = movementUnit(movement.units);
  const source = actor._source?.system?.attributes?.movement;
  const lines = [];
  for (const [key, def] of Object.entries(CONFIG.DND5E.movementTypes)) {
    const value = movement[key];
    const base = source?.[key] || movement.fromSpecies?.[key];
    if (def.hidden || (!value && !base && key !== "walk")) continue;
    lines.push(localize(def.label) + ": " + fmt(value || 0) + " " + unit +
      (base && String(base) !== String(value) ? " (base " + base + ")" : ""));
  }
  const encumbrance = CONFIG.DND5E.encumbrance.speedReduction;
  const burden = ["exceedingCarryingCapacity", "heavilyEncumbered", "encumbered"].find(key => active(actor, key));
  const reduction = encumbrance?.[burden]?.[movement.units];
  if (burden === "exceedingCarryingCapacity") lines.push("Over capacity: speed capped at " + (reduction ?? 0) + " " + unit);
  else if (reduction) lines.push("Encumbrance: -" + reduction + " " + unit);
  if (actor.hasConditionEffect?.("noMovement")) lines.push("A condition prevents movement.");
  else if (actor.hasConditionEffect?.("crawl")) lines.push("A condition limits movement to crawling.");
  if (actor.hasConditionEffect?.("halfMovement")) lines.push("A condition halves speed.");
  const exhaustion = actor.system.attributes.exhaustion;
  const exhaustionReduction = CONFIG.DND5E.conditionTypes.exhaustion?.reduction?.speed;
  if (exhaustion && exhaustionReduction && game.settings.get("dnd5e", "rulesVersion") === "modern" &&
      !actor.system.traits?.ci?.value?.has("exhaustion")) lines.push("Exhaustion: -" + exhaustion * exhaustionReduction + " ft.");
  lines.push(contribution("Movement bonus", movement.bonus));
  return ["Movement", lines];
}

function visionDetails(actor) {
  const senses = actor.system.attributes.senses;
  const lines = [];
  for (const [key, range] of Object.entries(senses?.ranges ?? {})) {
    if (range > 0) lines.push((localize(CONFIG.DND5E.senses[key]?.label) || key) + ": " + range + " " + movementUnit(senses.units));
  }
  if (senses?.special) lines.push(senses.special);
  const visibleTokens = actor.getActiveTokens?.(false, true)?.filter(token => token.isOwner) ?? [];
  const token = actor.token ?? (visibleTokens.length === 1 ? visibleTokens[0] : null);
  if (token?.isOwner && token.sight) {
    const { enabled, range, visionMode } = token.sight;
    const label = localize(CONFIG.Canvas.visionModes?.[visionMode]?.label) || visionMode;
    lines.push("Scene token vision: " + (enabled ? [label, range ? "range " + range + " " + (globalThis.canvas?.scene?.grid.units ?? "") : ""].filter(Boolean).join(", ") : "disabled"));
    const modes = (token.detectionModes ?? []).filter(mode => mode.enabled && mode.id !== "basicSight");
    for (const mode of modes) {
      const name = localize(CONFIG.Canvas.detectionModes?.[mode.id]?.label) || mode.id;
      lines.push(name + (mode.range ? ": " + mode.range + " " + (globalThis.canvas?.scene?.grid.units ?? "") : ""));
    }
  }
  return lines.length ? ["Vision and senses", lines] : null;
}

// dnd5e 6 moved roll data. Branch before reading legacy fields: their getters log warnings.
const modernRollData = () => Number.parseInt(game.system.version, 10) >= 6;

function concentrationDetails(actor) {
  const c = actor.system.attributes.concentration;
  if (!c) return null;
  const effects = [...(actor.concentration?.effects ?? [])];
  const prefixes = new Set([localize("EFFECT.DND5E.StatusConcentrating") + ": ", "Concentrating: "]);
  const names = effects.map(effect => {
    const prefix = [...prefixes].find(value => effect.name.startsWith(value));
    return prefix ? effect.name.slice(prefix.length) : effect.name;
  });
  const lines = [
    "Concentrating: " + (names.join(", ") || "none"),
    "Capacity: " + effects.length + " / " + c.limit,
    "Save: " + signed(c.save) + " (" + labelAbility(c.ability || CONFIG.DND5E.defaultAbilities.concentration) + ")",
    contribution("Concentration bonus", (modernRollData() ? c.roll?.bonus : c.bonuses?.save))
  ];
  if (typeof actor.getConcentrationDC === "function") {
    lines.push("Damage save DC: half damage rounded down (minimum " + actor.getConcentrationDC(0) + ").");
    const cap = actor.getConcentrationDC(10000);
    if (cap < 5000) lines.push("Maximum DC: " + cap);
    lines.push("24 damage: DC " + actor.getConcentrationDC(24));
  }
  return ["Concentration", lines];
}

function classDetails(actor, target) {
  const id = target.closest("[data-item-id]")?.dataset.itemId;
  const item = actor.items.get(id);
  if (item?.type !== "class") return null;
  const next = item.system.levels + 1;
  if (actor.system.details.level >= CONFIG.DND5E.maxLevel) return [item.name, ["Maximum character level reached."]];
  const lines = [];
  const documents = [item, item.subclass].filter(Boolean);
  for (const doc of documents) {
    for (const entry of doc.advancement?.byLevel?.[next] ?? []) {
      const title = entry.title || entry._defaultTitle;
      if (title) lines.push(localize(title));
    }
    for (const scale of Object.values(doc.advancement?.byId ?? {})) {
      if (scale.constructor.typeName !== "ScaleValue") continue;
      const current = scale.valueForLevel?.(next - 1)?.display;
      const upcoming = scale.valueForLevel?.(next)?.display;
      if (upcoming != null && upcoming !== current && scale.title) {
        lines.push(scale.title + ": " + (current == null ? "" : current + " to ") + upcoming);
      }
    }
  }
  const table = spellProgression(item, CONFIG.DND5E, CONFIG.Actor.documentClass);
  if (table) {
    const gained = table.ranks.map(rank => {
      const previous = table.rows[next - 2]?.[rank] ?? 0;
      const current = table.rows[next - 1]?.[rank] ?? 0;
      return previous === current ? "" : "Rank " + rank + ": " + previous + " to " + current;
    }).filter(Boolean);
    if (gained.length) lines.push("Class slots: " + gained.join(", "));
  }
  return [item.name + " level " + next, [...new Set(lines)].slice(0, 8).concat(lines.length ? [] : ["No advancement or slot changes recorded for this level."])];
}
function rollDetails(actor, target, saveAbility) {
  const type = saveAbility ? "ability" : target.dataset.type;
  const rollAdjustments = {};
  actor.addRollExhaustion?.([], rollAdjustments);
  const exhaustion = contribution("Exhaustion", rollAdjustments.exhaustion);
  const { abilities, attributes, skills, tools } = actor.system;
  const modern = modernRollData();
  const global = modern ? actor.system.rolls?.ability : actor.system.bonuses?.abilities;
  const globalBonus = kind => modern ? global?.[kind]?.bonus : global?.[kind];
  const abilityBonus = (ability, kind) => modern ? ability?.[kind]?.roll?.bonus : ability?.bonuses?.[kind];
  const key = target.dataset.key ?? target.closest("[data-key]")?.dataset.key;
  if (type === "ability") {
    const id = saveAbility ?? target.dataset.ability;
    const ability = abilities[id];
    if (!ability) return null;
    const save = target.dataset.tidySheetPart === "ability-save-roller";
    const kind = save ? "save" : "check";
    const lines = [
      labelAbility(id) + ": " + signed(ability.mod),
      contribution("Proficiency", proficiencyTerm(modern ? ability[kind]?.prof : ability[kind + "Prof"])),
      contribution("Ability bonus", abilityBonus(ability, kind)),
      contribution(save ? "Global save bonus" : "Global check bonus", globalBonus(kind)),
      save && id === "dex" ? contribution("Cover", attributes.ac.cover) : "",
      exhaustion
    ];
    return [save ? "Saving throw" : "Ability check", lines];
  }
  if (type === "initiative") {
    const init = attributes.init;
    const id = init.ability || CONFIG.DND5E.defaultAbilities.initiative;
    const lines = [
      labelAbility(id) + ": " + signed(init.mod),
      contribution("Proficiency", proficiencyTerm(init.prof)),
      contribution("Initiative bonus", (modern ? init.roll?.bonus : init.bonus)),
      contribution("Ability check bonus", abilityBonus(abilities[id], "check")),
      contribution("Global check bonus", globalBonus("check")),
      exhaustion
    ];
    if (game.settings.get("dnd5e", "initiativeScore") === "all") lines.push("Fixed initiative: " + init.score);
    if (game.settings.get("dnd5e", "initiativeDexTiebreaker")) lines.push("Ability score tiebreaker: " + signed(abilities[id].value / 100));
    if (game.settings.get("dnd5e", "rulesVersion") === "legacy" && actor.getFlag("dnd5e", "initiativeAlert")) lines.push("Alert: +5");
    return ["Initiative", lines];
  }
  if (type === "deathSave") {
    const lines = ["Target DC 10", contribution("Death save bonus", (modern ? attributes.death.roll?.bonus : attributes.death.bonuses?.save))];
    if (actor.getFlag("dnd5e", "diamondSoul")) lines.push("Diamond Soul proficiency: " + signed(attributes.prof));
    return ["Death saving throw", lines];
  }
  const check = type === "tool" ? tools?.[key] : skills?.[key];
  if ((type === "skill" || type === "tool" || target.matches(".skill-list-item")) && check) {
    const ability = abilities[check.ability];
    const kind = type === "tool" ? "tool" : "skill";
    return [kind === "tool" ? "Tool check" : "Skill check", [
      labelAbility(check.ability) + ": " + signed(ability?.mod ?? 0),
      contribution("Proficiency", proficiencyTerm(check.prof)),
      contribution("Check-specific bonus", (modern ? check.roll?.bonus : check.bonuses?.check)),
      contribution("Ability check bonus", abilityBonus(ability, "check")),
      contribution("Global " + kind + " bonus", globalBonus(kind)),
      contribution("Global check bonus", globalBonus("check")),
      exhaustion
    ]];
  }
  return activityDetails(actor, target);
}

function proficiencyTerm(proficiency) {
  if (!proficiency?.hasProficiency) return null;
  return proficiency.term ?? proficiency.flat;
}

function activityDetails(actor, target) {
  if (!target.matches('[data-action="use"], button[data-activity-id]')) return null;
  const item = actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  if (!item || !item.system.activities) return null;
  const id = target.closest("[data-activity-id]")?.dataset.activityId;
  const activities = id ? [item.system.activities.get(id)] : [...item.system.activities];
  const lines = [];
  for (const activity of activities) {
    if (!activity) continue;
    const label = activity.name || item.name;
    const attack = activity.labels?.toHit;
    if (attack != null && attack !== "") lines.push(label + " attack: " + signed(attack));
    const save = activity.labels?.save;
    const dc = typeof save === "object" ? save.dc : activity.save?.dc?.value;
    if (dc != null) lines.push(label + " save DC: " + dc);
  }
  return lines.length ? ["Activity rolls", lines.slice(0, 8)] : null;
}
