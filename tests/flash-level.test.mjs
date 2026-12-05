import test from "node:test";
import assert from "node:assert/strict";

globalThis.Hooks = { on: () => {}, once: () => {} };
globalThis.game = { release: { generation: 14 }, modules: new Map([["flash-rolls-5e", { active: true }]]) };

const views = [];
const pans = [];
const levels = new Map([["ground", { id: "ground" }], ["upper", { id: "upper" }]]);
const scene = {
  levels,
  availableLevels: new Set(levels.values()),
  view: (options) => { views.push(options); return Promise.resolve(); }
};
const controlled = [];
globalThis.canvas = {
  ready: true, loading: false, level: { id: "ground" }, scene, tokens: { controlled },
  animatePan: (o) => pans.push(o)
};

const { goToToken } = await import("../scripts/flash-level.mjs");

const token = (id, level) => {
  const t = { id, controlled: false, destroyed: false, center: { x: 1, y: 2 }, document: { _source: { level } } };
  t.control = ({ releaseOthers }) => { if (releaseOthers) controlled.length = 0; t.controlled = true; controlled.push(t); };
  return t;
};
function reset() {
  views.length = 0; pans.length = 0; controlled.length = 0;
  canvas.level = { id: "ground" }; canvas.loading = false;
  scene.availableLevels = new Set(levels.values());
  game.release.generation = 14;
}

test("another level: views it with the token selected and centred", () => {
  reset();
  assert.equal(goToToken(token("a", "upper")), "level");
  assert.deepEqual(views, [{ level: "upper", controlledTokens: ["a"], panToken: "a" }]);
  assert.equal(pans.length, 0);
});

test("shift keeps the other picks", () => {
  reset();
  const h = token("h", "ground"); h.controlled = true; controlled.push(h);
  goToToken(token("a", "upper"), { shift: true });
  assert.deepEqual(views[0].controlledTokens, ["a", "h"]);
});

test("same level: pans and selects, releasing others", () => {
  reset();
  const h = token("h", "ground"); h.controlled = true; controlled.push(h);
  const a = token("a", "ground");
  assert.equal(goToToken(a), "pan");
  assert.equal(views.length, 0);
  assert.deepEqual(pans, [{ x: 1, y: 2, duration: 250 }]);
  assert.deepEqual(controlled.map((t) => t.id), ["a"]);
});

test("a level the user cannot view, or Foundry 13: pans instead", () => {
  reset();
  scene.availableLevels = new Set([levels.get("ground")]);
  assert.equal(goToToken(token("a", "upper")), "pan");
  reset();
  game.release.generation = 13;
  assert.equal(goToToken(token("b", "upper")), "pan");
  assert.equal(views.length, 0);
});

test("loading canvas or no token: nothing", () => {
  reset();
  canvas.loading = true;
  assert.equal(goToToken(token("a", "upper")), false);
  canvas.loading = false;
  assert.equal(goToToken(null), false);
});
