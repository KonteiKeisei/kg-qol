import test from "node:test";
import assert from "node:assert/strict";
import { leaderResult, modifierFor, bestModifier, rowTotal } from "../scripts/group-leader.mjs";

const row = (id, modifier, total) => ({ id, name: id, modifier, total });

test("the user's example: 14 vs DC 16, two helpers pass, one fails, 15 fails", () => {
  const r = leaderResult([row("cal", 7, 14), row("ursula", 3, 18), row("jax", 2, 17), row("ava", 1, 9)], 16);
  assert.equal(r.leader.id, "cal");
  assert.deepEqual([r.help, r.hurt, r.total, r.success, r.done], [2, 1, 15, false, true]);
});

test("helpers can carry a leader over the DC", () => {
  const r = leaderResult([row("a", 5, 15), row("b", 1, 16), row("c", 0, 20)], 16);
  assert.deepEqual([r.total, r.success], [17, true]);
});

test("meeting the DC exactly counts as a helper success", () => {
  const r = leaderResult([row("a", 5, 10), row("b", 1, 16)], 16);
  assert.deepEqual([r.help, r.hurt, r.total], [1, 0, 11]);
});

test("best modifier leads; a tie goes to the first on the card", () => {
  assert.equal(leaderResult([row("a", 4, 10), row("b", 6, 10), row("c", 6, 10)], 12).leader.id, "b");
});

test("the GM's pick leads instead", () => {
  const r = leaderResult([row("a", 9, 20), row("b", 1, 12)], 15, "b");
  assert.equal(r.leader.id, "b");
  assert.equal(r.picked, true);
  assert.deepEqual([r.help, r.total, r.success], [1, 13, false]);
});

test("waiting rolls hold the result open", () => {
  const r = leaderResult([row("a", 5, 14), row("b", 1, null), row("c", 0, 18)], 16);
  assert.deepEqual([r.waiting, r.done, r.success, r.total], [1, false, null, 15]);
  const noLeader = leaderResult([row("a", 5, null), row("b", 1, 18)], 16);
  assert.deepEqual([noLeader.total, noLeader.waiting], [null, 1]);
});

test("no DC or a single roller: the rule does not apply", () => {
  assert.equal(leaderResult([row("a", 5, 14), row("b", 1, 18)], ""), null);
  assert.equal(leaderResult([row("a", 5, 14)], 15), null);
});

test("modifiers by request type, numbers or { value }", () => {
  const actor = { system: {
    skills: { prc: { total: 7 } },
    abilities: { dex: { mod: 3, save: { value: 5 } }, str: { mod: 2, save: 4, check: { value: 3 } } } } };
  assert.equal(modifierFor(actor, { type: "skill", key: "prc" }), 7);
  assert.equal(modifierFor(actor, { type: "save", key: "dex" }), 5);
  assert.equal(modifierFor(actor, { type: "save", key: "str" }), 4);
  assert.equal(modifierFor(actor, { type: "ability", key: "str" }), 3);
  assert.equal(modifierFor(actor, { type: "ability", key: "dex" }), 3);
  assert.equal(modifierFor(actor, { type: "misc", key: "init" }), null);
  assert.equal(bestModifier(actor, [{ type: "skill", key: "prc" }, { type: "save", key: "dex" }]), 7);
});

test("row totals come from the stored roll", () => {
  assert.equal(rowTotal({ roll: { total: 12 } }), 12);
  assert.equal(rowTotal({}), null);
});
