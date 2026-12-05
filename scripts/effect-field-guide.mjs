const traitNames = {
  di: ["Damage immunity", "Become immune to a damage type", "fire"],
  dr: ["Damage resistance", "Take half damage from a damage type", "cold"],
  dv: ["Damage vulnerability", "Take double damage from a damage type", "radiant"],
  ci: ["Condition immunity", "Become immune to a condition", "poisoned"],
  languages: ["Known language", "Gain or remove a language", "common"],
  armorProf: ["Armor proficiency", "Gain or remove proficiency with armor", "lgt"],
  weaponProf: ["Weapon proficiency", "Gain or remove proficiency with weapons", "sim"]
};

const lightLevels = [["bright", "Bright"], ["dim", "Dim"], ["dark", "Dark"]];
const kgLight = {
  "kg-light-condition.sightAs": ["Treat the token's sight as a light level", "Use this level when an effect is gated by what the actor sees.", "light level sight dim dark bright", "CUSTOM", undefined, false, lightLevels],
  "kg-light-condition.thermalOnly": ["See only by heat", "Restrict the actor to thermal detection.", "thermal vision heat", "CUSTOM", undefined, false, [["true", "Enable thermal-only sight"], ["false", "Leave thermal-only sight off"]]],
  "kg-light-condition.nightVision": ["Green night vision range", "Enable green night vision out to this distance in feet.", "green darkness sight darkvision range", "CUSTOM", "60 or 120 ft (enter the number only)"]
};

const known = {
  "flags.chris-premades.senses.magicalDarkness": ["See through magical darkness", "Allow Chris's Premades to recognize sight through magical darkness.", "devils sight devil magical darkness vision", "OVERRIDE", "1"],
  "flags.chris-premades.turnImmunity": ["Immunity to turning", "Tell Chris's Premades turning automation that the actor is immune.", "turn undead immunity", "OVERRIDE", undefined, false, [["1", "Grant immunity"]]],
  "flags.chris-premades.turnResistance": ["Resistance to turning", "Tell Chris's Premades turning automation that the actor has resistance.", "turn undead resistance", "OVERRIDE", undefined, false, [["1", "Grant resistance"]]],
  "system.attributes.ac.bonus": ["Armor Class bonus", "Raise or lower AC without replacing its calculation.", "armor defence defense shield", "ADD", "2"],
  "system.attributes.hp.max": ["Maximum hit points", "Raise or lower the maximum HP.", "health aid maximum hit points", "ADD", "5"],
  "system.attributes.hp.temp": ["Temporary hit points", "Set the actor's temporary HP.", "temporary health temp hp", "OVERRIDE", "5"],
  "system.attributes.movement.all": ["All movement speeds", "Modify every movement speed the actor already has.", "speed slow haste movement", "CUSTOM", "+10, -10, or *2", true, [["+10", "Increase each speed by 10"], ["-10", "Reduce each speed by 10"], ["*2", "Double each speed"]]],
  "system.traits.size": ["Creature size", "Set the actor's size category.", "enlarge reduce small medium large", "OVERRIDE"],
  "system.attributes.ac.calc": ["Armor Class calculation", "Choose the formula the actor uses to calculate AC.", "armor armour mage armor natural armor unarmored", "OVERRIDE"],
  "system.attributes.spellcasting": ["Spellcasting ability", "Choose the ability the actor uses for spellcasting.", "spell ability mental casting", "OVERRIDE"],
  "ATL.light.color": ["Token light color", "Set the color of light emitted by the token.", "torch aura glow hex", "OVERRIDE", "#ff8800"],
  "ATL.light.bright": ["Bright light radius", "Set how far the token emits bright light.", "torch illumination radius", "OVERRIDE", "20"],
  "ATL.light.dim": ["Dim light radius", "Set how far the token emits dim light.", "torch illumination radius", "OVERRIDE", "40"],
  "ATL.sight.range": ["Token sight range", "Set how far the token can see.", "vision darkvision range", "OVERRIDE", "60"],
  "ATL.sight.visionMode": ["Token vision mode", "Set the token's vision mode.", "darkvision basic vision", "OVERRIDE"],
  "ATL.sight.enabled": ["Token vision enabled", "Turn the token's vision on or off.", "blind sight vision", "OVERRIDE"],
  "ATL.hidden": ["Hide token", "Set whether the token is hidden.", "visibility conceal token", "OVERRIDE"],
  "ATL.alpha": ["Token opacity", "Set the token's opacity between 0 and 1.", "transparency invisible fade", "OVERRIDE", "0.5"]
};

function localize(text) {
  return typeof text === "string" ? game.i18n.localize(text) : "";
}

function humanize(text) {
  return text.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_.-]+/g, " ").trim();
}

export function fieldGuide(key, dae) {
  if (Object.hasOwn(known, key)) return known[key];
  if (Object.hasOwn(kgLight, key)) return kgLight[key];
  if (key.startsWith("kg-light-condition.detection.")) {
    const detectionId = key.slice("kg-light-condition.detection.".length);
    const label = localize(CONFIG.Canvas.detectionModes?.[detectionId]?.label) || humanize(detectionId);
    return [label + " detection range", "Give the actor this detection mode at the specified range in feet.", "vision detection range", "CUSTOM", "30 or 60"];
  }
  const condition = /^flags\.chris-premades\.(CR|CV)\.(.+)$/.exec(key);
  if (condition) {
    const kind = condition[1] === "CR" ? "Resistance" : "Vulnerability";
    const label = localize(CONFIG.DND5E.conditionTypes?.[condition[2]]?.name) || humanize(condition[2]);
    return [kind + " to " + label, "", "condition " + kind, "OVERRIDE", undefined, false, [["1", "Enable " + kind.toLowerCase()]]];
  }
  const trait = /^system\.traits\.(\w+)\.value$/.exec(key)?.[1];
  if (Object.hasOwn(traitNames, trait) && dae) {
    const [label, description, example] = traitNames[trait];
    return [label, description + ".", "grant add remove", "CUSTOM", "-" + example, true];
  }
  const speed = /^system\.attributes\.movement\.(walk|fly|swim|climb|burrow)$/.exec(key)?.[1];
  if (speed) return [humanize(speed) + " speed", "Add to or subtract from this movement speed.", "movement slow haste speed", "ADD", "10 or -10"];
  const sense = /^system\.attributes\.senses\.(darkvision|blindsight|tremorsense|truesight)$/.exec(key)?.[1];
  if (sense) return [humanize(sense) + " range", "Give the actor at least this range for the sense.", "vision sight sense range", "UPGRADE", "60"];
  const ability = /^system\.abilities\.(\w+)\.(value|max|proficient|bonuses\.(?:check|save))$/.exec(key);
  if (ability) {
    const name = localize(CONFIG.DND5E.abilities?.[ability[1]]?.label) || ability[1];
    const type = ability[2];
    if (type === "proficient") return [name + " saving throw proficiency", "Set proficiency for this saving throw.", "save proficiency", "OVERRIDE"];
    if (type.startsWith("bonuses.")) {
      const roll = type.endsWith("save") ? "saving throw" : "ability check";
      return [name + " " + roll + " bonus", "Add a modifier to this " + roll + ".", "penalty bless bonus", "ADD", "2 or 1d4"];
    }
    const maximum = type === "max" ? " maximum" : "";
    return [name + " ability score" + maximum, "Increase or decrease the ability score" + maximum + ".", "stat ability score", "ADD", "2 or -2"];
  }
  const skill = /^system\.skills\.(\w+)\.(value|ability|bonuses\.(?:check|passive))$/.exec(key);
  if (skill) {
    const name = localize(CONFIG.DND5E.skills?.[skill[1]]?.label) || skill[1];
    if (skill[2] === "value") return [name + " proficiency", "Set the proficiency level for this skill.", "expertise half proficiency", "OVERRIDE"];
    if (skill[2] === "ability") return [name + " ability", "Choose the ability used for this skill.", "skill ability", "OVERRIDE"];
    const passive = skill[2].endsWith("passive") ? " passive" : "";
    return [name + passive + " skill bonus", "Add a modifier to this skill.", "skill check penalty", "ADD", passive ? "5 or -5" : "2 or 1d4"];
  }
  const bonus = /^system\.bonuses\.(abilities|mwak|rwak|msak|rsak)\.(check|save|skill|attack|damage)$/.exec(key);
  if (bonus) {
    const types = { abilities: "All", mwak: "Melee weapon", rwak: "Ranged weapon", msak: "Melee spell", rsak: "Ranged spell" };
    const rolls = { check: "ability check", save: "saving throw", skill: "skill check" };
    const roll = rolls[bonus[2]] ?? bonus[2];
    return [types[bonus[1]] + " " + roll + " bonus", "Add a modifier to matching rolls.", "penalty bless bane formula dice", dae ? "CUSTOM" : "ADD", "2 or 1d4"];
  }
  const midi = /^flags\.midi-qol\.(advantage|disadvantage)\.(.+)$/.exec(key);
  if (midi) {
    const roll = /^(?:ability\.)?(check|save|skill)\.(.+)$/.exec(midi[2]);
    let target = humanize(midi[2]);
    if (roll) {
      const type = { check: "ability checks", save: "saving throws", skill: "skill checks" }[roll[1]];
      const config = roll[1] === "skill" ? CONFIG.DND5E.skills : CONFIG.DND5E.abilities;
      const subject = roll[2] === "all" ? "all" : localize(config?.[roll[2]]?.label) || humanize(roll[2]);
      target = subject + " " + type;
    } else if (midi[2] === "all") target = "all supported rolls";
    return [humanize(midi[1]) + " on " + target, "Set whether Midi-QOL grants " + midi[1] + " on these rolls.", "roll advantage disadvantage", "OVERRIDE"];
  }
  return [];
}

function optionPairs(choices) {
  if (Array.isArray(choices)) {
    return choices.flatMap(choice => {
      if (choice && typeof choice === "object") return choice.value == null ? [] : [[String(choice.value), localize(choice.label) || String(choice.value)]];
      return typeof choice === "string" || typeof choice === "number" ? [[String(choice), String(choice)]] : [];
    });
  }
  if (!choices || typeof choices !== "object") return [];
  return Object.entries(choices).map(([value, label]) => [value, localize(label?.label ?? label) || value]);
}

function schemaField(app, key) {
  if (!key.startsWith("system.")) return undefined;
  const effect = app.document ?? app.object;
  const parent = effect?.parent;
  const itemEffect = effect?.flags?.dnd5e?.type === "enchantment";
  const actor = parent?.documentName === "Actor" ? parent : parent?.actor;
  const schema = (itemEffect ? parent?.system?.schema : actor?.system?.schema) ?? CONFIG.Actor.dataModels?.character?.schema;
  return schema?.getField?.(key.slice(7));
}

export function valueGuide(app, key, nativeChoices = []) {
  const spec = app.validSpecsToUse?.allSpecsObj?.[key];
  const dae = typeof app.getOptionsForSpec === "function";
  const [, , , suggestedMode, example, freeform, registeredChoices] = fieldGuide(key, dae);
  const field = spec?.fieldType ?? schemaField(app, key);
  let choices = registeredChoices ?? nativeChoices;
  if (!choices.length && dae) {
    try {
      choices = optionPairs(spec?.options ?? app.getOptionsForSpec({ key }));
    } catch (error) {
      console.debug("KG QoL | DAE could not resolve Active Effect choices", key, error);
    }
  }
  if (!choices.length) choices = optionPairs(field?.choices ?? field?.options?.choices);
  const boolean = field instanceof foundry.data.fields.BooleanField ||
    key === "ATL.sight.enabled" || key === "ATL.hidden" ||
    /^flags\.midi-qol\.(advantage|disadvantage)\./.test(key);
  if (!choices.length && boolean) choices = [["true", "Yes"], ["false", "No"]];
  const mode = Number.isInteger(spec?.forcedMode) && spec.forcedMode >= 0
    ? spec.forcedMode : CONST.ACTIVE_EFFECT_MODES[suggestedMode ?? (boolean ? "OVERRIDE" : "")];
  const number = field instanceof foundry.data.fields.NumberField;
  const hint = example ? "Examples: " + example
    : number ? "Enter a number, for example 5 or -2. The change mode determines how it is applied."
    : choices.length ? "" : "This field has no registered value examples.";
  return { choices, mode, hint, freeform: Boolean(freeform) };
}

function category(key, source) {
  if (key.startsWith("system.abilities.") || key.startsWith("system.skills.") || key.startsWith("system.bonuses.abilities.")) return "Abilities, skills, and saves";
  if (key.startsWith("kg-light-condition.")) return "KG Light Condition";
  if (key.startsWith("ATL.")) return "Active Token Lighting";
  if (key.startsWith("flags.midi-qol.")) return "Midi-QOL";
  if (key.startsWith("flags.chris-premades.") || key.startsWith("flags.cpr.")) return "Chris's Premades";
  const moduleId = /^flags\.(kg-[^.]+)\./.exec(key)?.[1];
  if (moduleId) return game.modules.get(moduleId)?.title ?? moduleId;
  if (key.startsWith("system.attributes.movement.")) return "Movement";
  if (key.startsWith("system.attributes.senses.")) return "Senses";
  if (key.startsWith("system.traits.")) return "Traits and proficiencies";
  if (key.startsWith("system.bonuses.")) return "Attack and damage";
  if (source && !["All", "Other", "Unknown"].includes(source)) {
    const path = "dae.fieldData.fieldCategories." + source;
    const translated = localize(path);
    return translated === path ? humanize(source) : translated;
  }
  return key.startsWith("system.") ? "D&D 5e" : "Foundry and modules";
}

export function catalog(app) {
  const browserFields = new Map((app.daeFieldBrowser?.enrichedFields ?? []).map(entry => [entry.key, entry]));
  const effect = app.document ?? app.object;
  const parent = effect?.parent;
  const actor = parent?.documentName === "Actor" ? parent : parent?.actor;
  const model = effect?.flags?.dnd5e?.type === "enchantment" ? parent?.system
    : actor?.system ?? game.system.model?.Actor?.character;
  const nativeFields = Object.keys(foundry.utils.flattenObject(model?.toObject?.() ?? model ?? {}))
    .filter(key => !key.split(".").some(segment => /^\d+$/.test(segment))).map(key => "system." + key);
  const supplemental = game.modules.get("kg-light-condition")?.active && effect?.flags?.dnd5e?.type !== "enchantment"
    ? [...Object.keys(kgLight), ...Object.keys(CONFIG.Canvas.detectionModes ?? {}).map(id => "kg-light-condition.detection." + id)]
    : [];
  const keys = new Set(app.validFields
    ? [...Object.keys(app.validFields), ...browserFields.keys()]
    : nativeFields);
  for (const key of supplemental) keys.add(key);
  const hidden = app.daeFieldBrowser?.constructor?.knownFieldData ?? {};
  return [...keys].filter(key => key !== "__" && hidden[key]?.category !== "Hidden").map(key => {
    const field = browserFields.get(key) ?? app.validFields?.[key];
    const [label, detail, keywords] = fieldGuide(key, Boolean(app.validFields));
    const fallback = key.startsWith("system.") ? key.slice(7)
      : key.startsWith("flags.") ? key.split(".").slice(2).join(".") : key;
    const name = label || (field?.name && field.name !== key ? localize(field.name) : humanize(fallback));
    const description = detail || (field?.description === key ? "" : localize(field?.description));
    const group = category(key, field?.category);
    const searchableValues = /^system\.traits\.\w+\.value$/.test(key)
      ? valueGuide(app, key).choices.map(choice => choice.join(" ")).join(" ") : "";
    const search = [key, name, description, group, keywords, searchableValues].filter(Boolean).join(" ").toLowerCase();
    return { key, name, description, group, search };
  }).sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
}
