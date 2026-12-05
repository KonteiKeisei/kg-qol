import test from "node:test";
import assert from "node:assert/strict";

const hooks = {};
globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };
const menu = { _ignoreTokenControl: false };
globalThis.foundry = { applications: { instances: new Map([["flash-rolls-menu", menu]]) } };
globalThis.game = { release: { generation: 14 }, modules: new Map([["flash-rolls-5e", { active: true }]]) };

const views = [];
const levels = new Map([["ground", { id: "ground" }], ["upper", { id: "upper" }], ["cellar", { id: "cellar" }]]);
const scene = {
  levels,
  availableLevels: new Set(levels.values()),
  view: (options) => { views.push(options); return Promise.resolve(); }
};
const controlled = [];
globalThis.canvas = { ready: true, loading: false, level: { id: "ground" }, scene, tokens: { controlled } };

await import("../scripts/flash-level.mjs");
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

const token = (id, level) => ({ id, controlled: false, destroyed: false, document: { _source: { level } } });
/** Select tokens the way Flash's bar does: flag up, control each (releaseOthers off), flag down later. */
async function flashSelect(...tokens) {
  menu._ignoreTokenControl = true;
  for (const t of tokens) { t.controlled = true; controlled.push(t); hooks.controlToken(t, true); }
  await tick();
  menu._ignoreTokenControl = false;
}
function reset() {
  views.length = 0;
  controlled.length = 0;
  canvas.level = { id: "ground" };
  scene.availableLevels = new Set(levels.values());
  game.release.generation = 14;
}

test("a token on another level brings that level into view, selected and panned to", async () => {
  reset();
  await flashSelect(token("a", "upper"));
  assert.deepEqual(views, [{ level: "upper", controlledTokens: ["a"], panToken: "a" }]);
});

test("a token on the viewed level changes nothing", async () => {
  reset();
  await flashSelect(token("a", "ground"));
  assert.equal(views.length, 0);
});

test("canvas clicks and box selections (flag down) are left to Foundry", async () => {
  reset();
  const t = token("a", "upper");
  t.controlled = true; controlled.push(t);
  hooks.controlToken(t, true);
  await tick();
  assert.equal(views.length, 0);
});

test("adding one token keeps the earlier selection in the request (Foundry keeps those on the new level)", async () => {
  reset();
  const here = token("h", "ground");
  here.controlled = true; controlled.push(here);
  await flashSelect(token("a", "upper"));
  assert.deepEqual(views, [{ level: "upper", controlledTokens: ["a", "h"], panToken: "a" }]);
});

test("select all stays put while one of them is on the viewed level", async () => {
  reset();
  await flashSelect(token("a", "upper"), token("b", "ground"), token("c", "cellar"));
  assert.equal(views.length, 0);
});

test("select all with none on the viewed level views the last one's level", async () => {
  reset();
  await flashSelect(token("a", "upper"), token("c", "cellar"));
  assert.equal(views.length, 1);
  assert.equal(views[0].level, "cellar");
  assert.deepEqual(views[0].controlledTokens, ["c", "a"]);
});

test("deselecting, a level the user cannot view, a loading canvas and Foundry 13 do nothing", async () => {
  reset();
  const t = token("a", "upper");
  menu._ignoreTokenControl = true;
  hooks.controlToken(t, false);
  await tick();
  menu._ignoreTokenControl = false;
  assert.equal(views.length, 0, "deselect");

  reset();
  scene.availableLevels = new Set([levels.get("ground")]);
  await flashSelect(token("b", "upper"));
  assert.equal(views.length, 0, "unavailable level");

  reset();
  canvas.loading = true;
  await flashSelect(token("c", "upper"));
  canvas.loading = false;
  assert.equal(views.length, 0, "loading");

  reset();
  game.release.generation = 13;
  await flashSelect(token("d", "upper"));
  assert.equal(views.length, 0, "Foundry 13");
});
