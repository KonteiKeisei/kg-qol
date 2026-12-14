import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../scripts/tidy-hover-details.mjs", import.meta.url), "utf8")
  .replace(/^import .*;\r?\n/, "");
const context = vm.createContext({
  Hooks: { on() {} },
  game: { system: { version: "6.1.0" }, i18n: { localize: key => key }, settings: { get: () => false } },
  CONFIG: { DND5E: { abilities: { con: { label: "Constitution" } }, defaultAbilities: { concentration: "con", initiative: "con" } } }
});
vm.runInContext(source, context);
const prof = { hasProficiency: true, term: 3 };
const forbidden = (object, keys) => {
  for (const key of keys) Object.defineProperty(object, key, { get() { throw Error("Deprecated getter: " + key); } });
  return object;
};
function actor(modern) {
  const a = modern
    ? forbidden({ mod: 2, check: { prof, roll: { bonus: "1d4" } }, save: { prof, roll: { bonus: "2" } } }, ["checkProf", "saveProf", "bonuses"])
    : { mod: 2, checkProf: prof, saveProf: prof, bonuses: { check: "1d4", save: "2" } };
  const check = modern ? forbidden({ ability: "con", prof, roll: { bonus: "4" } }, ["bonuses"])
    : { ability: "con", prof, bonuses: { check: "4" } };
  const init = modern ? forbidden({ ability: "con", mod: 2, prof, roll: { bonus: "5" } }, ["bonus"])
    : { ability: "con", mod: 2, prof, bonus: "5" };
  const concentration = modern ? forbidden({ save: 8, ability: "con", limit: 1, roll: { bonus: "6" } }, ["bonuses"])
    : { save: 8, ability: "con", limit: 1, bonuses: { save: "6" } };
  const system = { abilities: { con: a }, skills: { test: check }, tools: { test: check },
    attributes: { init, concentration, death: modern ? forbidden({ roll: { bonus: "7" } }, ["bonuses"]) : { bonuses: { save: "7" } } } };
  if (modern) {
    system.rolls = { ability: Object.fromEntries(["check", "save", "skill", "tool"].map(k => [k, { bonus: "3" }])) };
    forbidden(system, ["bonuses"]);
  } else system.bonuses = { abilities: { check: "3", save: "3", skill: "3", tool: "3" } };
  return { system, getFlag: () => false };
}
function details(a, type, save = false) {
  const target = { dataset: { type, ability: "con", key: "test", ...(save ? { tidySheetPart: "ability-save-roller" } : {}) }, closest: () => null, matches: () => false };
  return context.rollDetails(a, target);
}
for (const version of ["5.3.3", "6.1.0", "6.2.0"]) {
  test(`hover bonuses on dnd5e ${version} avoid deprecated getters`, () => {
    context.game.system.version = version;
    const a = actor(Number(version[0]) >= 6);
    const cases = [
      ["ability", false, "Ability bonus: 1d4"], ["ability", true, "Ability bonus: 2"],
      ["initiative", false, "Initiative bonus: 5"], ["deathSave", false, "Death save bonus: 7"],
      ["skill", false, "Check-specific bonus: 4"], ["tool", false, "Global tool bonus: 3"]
    ];
    for (const [type, save, expected] of cases) {
      const [, lines] = details(a, type, save);
      assert.ok(lines.includes(expected), `${type}: ${lines.join("; ")}`);
      if (type === "ability") assert.ok(lines.includes("Proficiency: +3"));
    }
    const [, lines] = context.concentrationDetails(a);
    assert.ok(lines.includes("Save: +8 (Constitution)"));
    assert.ok(lines.includes("Concentration bonus: 6"));
  });
}
