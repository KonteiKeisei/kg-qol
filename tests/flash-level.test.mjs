import test from "node:test";
import assert from "node:assert/strict";

let init;
globalThis.Hooks = { on: () => {}, once: (name, fn) => { if (name === "init") init = fn; } };
globalThis.game = { user: { isGM: true }, release: { generation: 14 }, modules: new Map([["flash-rolls-5e", { active: true }]]) };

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

const { goToToken, partyTokenOf } = await import("../scripts/flash-level.mjs");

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

/* ---- people riding in a party token ---- */

const group = (id, members, { flags = {}, hidden = false, level = "ground" } = {}) => {
  const t = token(id, level);
  t.actor = { id: `actor-${id}`, type: "group", flags, system: { members: members.map((m) => ({ actor: { id: m } })) } };
  t.document.hidden = hidden;
  return t;
};
const kg = (party = {}) => ({ "kg-cities": { party: { number: 1, ...party } } });

test("the party token someone rides in: a KG party first, retired ones never", () => {
  reset();
  const plain = group("plain", ["bo"]), party = group("party", ["bo", "pj"], { flags: kg() }), old = group("old", ["sean"], { flags: kg({ retired: true }) });
  canvas.tokens.placeables = [plain, old, party];
  assert.equal(partyTokenOf("bo"), party);
  assert.equal(partyTokenOf("sean"), null);
  assert.equal(partyTokenOf("nobody"), null);
  canvas.tokens.placeables = [plain];
  assert.equal(partyTokenOf("bo"), plain);
});

test("a hidden party token is only found for the GM", () => {
  reset();
  const party = group("party", ["bo"], { flags: { "kg-realms": { party: {} } }, hidden: true });
  canvas.tokens.placeables = [party];
  assert.equal(partyTokenOf("bo"), party);
  game.user.isGM = false;
  assert.equal(partyTokenOf("bo"), null);
  game.user.isGM = true;
});

test("Alt+click: their own token first, else the party token, else left to Flash", () => {
  reset();
  let handler, on = true;
  globalThis.document = { addEventListener: (_name, fn) => { handler = fn; } };
  game.settings = { get: () => on };
  init();
  const click = (actorId, altKey = true) => {
    const row = { dataset: { actorId }, closest: () => ({}) };
    const event = { altKey, button: 0, shiftKey: false, stopped: false, preventDefault() {}, stopImmediatePropagation() { this.stopped = true; },
      target: { closest: (s) => (s === ".actor.drag-wrapper" ? row : null) } };
    handler(event);
    return event.stopped;
  };
  const party = group("party", ["bo", "pj"], { flags: kg() }), own = token("own", "ground");
  own.actor = { id: "pj", type: "character" };
  canvas.tokens.placeables = [party, own];
  assert.equal(click("bo"), true);
  assert.deepEqual(controlled.map((t) => t.id), ["party"]);
  assert.equal(click("pj"), true);
  assert.deepEqual(controlled.map((t) => t.id), ["own"]);
  assert.equal(click("nobody"), false);
  assert.equal(click("bo", false), false);
  on = false;
  assert.equal(click("bo"), false);
});
