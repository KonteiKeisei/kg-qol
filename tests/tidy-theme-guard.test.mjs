// node tests/tidy-theme-guard.test.mjs : the guarded stylesheet ends with the same rule texts Tidy's real calls
// would leave, makes no real change for a same-text swap, and reads right while changes are held.
import assert from "node:assert/strict";

globalThis.Hooks = { once() {}, on() {} };

// Stand-in for CSSStyleSheet: rules are objects with cssText; text is trimmed so equal CSS gives equal cssText.
class FakeSheet {
  constructor() { this._r = []; this.realOps = 0; }
  get cssRules() { return this._r; }
  insertRule(text, index = 0) {
    if (/BAD/.test(text)) throw new SyntaxError("bad rule");
    if (index > this._r.length) throw new RangeError("index");
    this._r.splice(index, 0, { cssText: String(text).trim() });
    this.realOps++;
    return index;
  }
  deleteRule(index) {
    if (index >= this._r.length) throw new RangeError("index");
    this._r.splice(index, 1);
    this.realOps++;
  }
}

const { guardStyleSheet } = await import(new URL("../scripts/tidy-theme-guard.mjs", import.meta.url));

let pending = [];
const queue = (fn) => pending.push(fn);
const settle = () => { const p = pending; pending = []; p.forEach((f) => f()); };
const texts = (s) => FakeSheet.prototype.__lookupGetter__("cssRules").call(s).map((r) => r.cssText);

function make(rules) {
  const s = new FakeSheet();
  for (const t of rules) FakeSheet.prototype.insertRule.call(s, t, s._r.length);
  s.realOps = 0;
  return s;
}
// What Tidy's applyStyleDeclarations does: snapshot, delete each match by index from the stale snapshot, insert at 0.
function tidyApply(sheet, id, newTexts) {
  const rules = Array.from(sheet.cssRules);
  const match = (r) => r.cssText.includes(`${id}:`);
  const n = rules.filter(match).length;
  for (let i = 0; i < n; i++) sheet.deleteRule(rules.findIndex(match));
  for (const t of newTexts) sheet.insertRule(t);
}

// Same text back: no real change at all.
{
  const base = ["A: one", "world: w", "B: two"];
  const s = make(base);
  assert.equal(guardStyleSheet(s, { SheetClass: FakeSheet, queue }), true);
  tidyApply(s, "A", ["A: one"]);
  assert.deepEqual(s.cssRules.map((r) => r.cssText), ["A: one", "world: w", "B: two"], "reads while held");
  settle();
  assert.equal(s.realOps, 0, "same-text swap makes no real change");
  assert.deepEqual(texts(s), base);
  assert.equal(s._kgThemeGuard.stats.skipped, 1);
}

// Changed text: one real delete and one real insert, same set of texts as unguarded.
{
  const base = ["world: w", "A: one", "B: two"];
  const plain = make(base); tidyApply(plain, "A", ["A: changed"]);
  const s = make(base); guardStyleSheet(s, { SheetClass: FakeSheet, queue });
  tidyApply(s, "A", ["A: changed"]); settle();
  assert.deepEqual([...texts(s)].sort(), [...texts(plain)].sort());
  assert.equal(s.realOps, 2);
}

// First time (nothing to delete), two declarations, and two sheets in one task.
{
  const s = make(["world: w"]); guardStyleSheet(s, { SheetClass: FakeSheet, queue });
  tidyApply(s, "A", ["A: one", "A: x"]);
  tidyApply(s, "B", ["B: two"]);
  assert.equal(s.cssRules.length, 4, "reads include held inserts");
  settle();
  assert.deepEqual([...texts(s)].sort(), ["A: one", "A: x", "B: two", "world: w"]);
  // Redraw both: nothing changes for real.
  s.realOps = 0;
  tidyApply(s, "A", ["A: one", "A: x"]); tidyApply(s, "B", ["B: two"]); settle();
  assert.equal(s.realOps, 0);
}

// Two matching rules (Tidy's stale index deletes position 0 twice): same result as unguarded.
{
  const base = ["A: old1", "A: old2", "world: w"];
  const plain = make(base); tidyApply(plain, "A", ["A: new"]);
  const s = make(base); guardStyleSheet(s, { SheetClass: FakeSheet, queue });
  tidyApply(s, "A", ["A: new"]); settle();
  assert.deepEqual([...texts(s)].sort(), [...texts(plain)].sort());
}

// Bad CSS and bad index throw like the real calls and leave the sheet as it was.
{
  const s = make(["A: one"]); guardStyleSheet(s, { SheetClass: FakeSheet, queue });
  assert.throws(() => s.insertRule("BAD"));
  assert.throws(() => s.deleteRule(5));
  settle();
  assert.deepEqual(texts(s), ["A: one"]);
  assert.equal(guardStyleSheet(s, { SheetClass: FakeSheet, queue }), false, "guards once");
}

console.log("tidy-theme-guard tests passed");
