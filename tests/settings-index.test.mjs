// node tests/settings-index.test.mjs : the indexed getSetting returns what core's search returns, through
// adds, replacements, deletes and clears, for world and user settings and duplicates.
import assert from "node:assert/strict";

let initFn;
globalThis.Hooks = { once: (name, fn) => { if (name === "init") initFn = fn; } };

// Minimal stand-ins: Collection extends Map like Foundry's; WorldSettings has core's getSetting.
class Collection extends Map {
  find(fn) { for (const v of this.values()) if (fn(v)) return v; return undefined; }
}
class WorldSettings extends Collection {
  getSetting(key, user = null) { return this.find((s) => (s.key === key) && (s.user === user)); }
  _initialize() { // core: clear, then super.set (Map's set) for each source entry
    this.clear();
    for (const d of this._source ?? []) Map.prototype.set.call(this, d.id, d);
  }
}
const coreGet = WorldSettings.prototype.getSetting;
globalThis.foundry = { documents: { collections: { WorldSettings } } };
globalThis.game = { settings: { register() {}, get() { return true; } } };

await import(new URL("../scripts/settings-index.mjs", import.meta.url));
initFn();

const c = new WorldSettings();
const doc = (id, key, user = null) => ({ id, key, user, value: id });
const check = (label) => {
  const keys = [["a.x", null], ["a.y", null], ["a.x", "u1"], ["b.z", null], ["missing", null], ["a.y", "u1"]];
  for (const [k, u] of keys) assert.equal(c.getSetting(k, u), coreGet.call(c, k, u), `${label}: ${k}/${u}`);
};

check("empty");
c.set("1", doc("1", "a.x"));
c.set("2", doc("2", "a.y"));
c.set("3", doc("3", "a.x", "u1"));
check("after adds");
assert.equal(c.getSetting("a.x").id, "1");
assert.equal(c.getSetting("a.x", "u1").id, "3");
c.set("4", doc("4", "a.x")); // duplicate key: first in order wins
check("duplicate");
assert.equal(c.getSetting("a.x").id, "1");
c.delete("1");
check("after delete of the first");
assert.equal(c.getSetting("a.x").id, "4");
c.set("2", doc("2b", "b.z")); // replace a document under the same id
check("after replace");
assert.equal(c.getSetting("a.y"), undefined);
c.clear();
check("after clear");
// _initialize refills through Map's own set, past the set hook (as core's DocumentCollection does)
const r = new WorldSettings();
r.getSetting("a.x"); // index built while empty
r._source = [doc("9", "a.x"), doc("8", "b.z")];
r._initialize();
assert.equal(r.getSetting("a.x")?.id, "9", "after _initialize");
assert.equal(r.getSetting("b.z")?.id, "8", "after _initialize");
const big = new WorldSettings();
for (let i = 0; i < 3000; i++) big.set(String(i), doc(String(i), `m.k${i}`));
let t = performance.now();
for (let i = 0; i < 20000; i++) coreGet.call(big, "m.k2999");
const slow = performance.now() - t;
t = performance.now();
for (let i = 0; i < 20000; i++) big.getSetting("m.k2999");
const fast = performance.now() - t;
assert.equal(big.getSetting("m.k2999").id, "2999");
console.log(`ok: indexed lookup matches core; 20000 lookups over 3000 settings: core ${slow.toFixed(0)} ms, indexed ${fast.toFixed(0)} ms`);
