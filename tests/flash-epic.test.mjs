import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../scripts/flash-epic.mjs", import.meta.url), "utf8");
const submitted = { dnd5e: { submitted: true } };

function fixture(mode, choice = "flash", expectedKey = "san") {
  const hooks = {}, logs = [], dialogs = [], closes = [], cards = [], requests = [], errors = [];
  const actors = ["Bo", "Jacques"].map((name, index) => ({
    name, id: name, uuid: "Actor." + name, isOwner: true,
    system: { abilities: { san: { mod: 4 - index } } },
    async rollAbilityCheck(config) {
      assert.equal(config.ability, "san");
      return [{ total: 15, toJSON: () => ({ total: 15 }) }];
    }
  }));
  class DialogV2 {
    static wait(data) { dialogs.push(data); return choice; }
  }
  class EpicRoll {
    static getChoices() {}
    static getRollLabel(key) { return key; }
  }
  const epic = { EpicRoll, Socket: {
    toggleRollButton() {},
    updateEpicRoll(data) {
      const session = epic._currentRoll;
      assert.equal(data.rollKey, "check.san");
      assert.equal(data.rollData.roll.total, data.value);
      session._results[data.uuid] = data.value;
      session.results.push({ actor: actors.find(a => a.uuid === data.uuid), roll: data.rollData.roll });
      if (session.results.length === 2) session.resolve({ results: session.results });
    },
    async dispatchEpicRoll(data) {
      requests.push(data);
      const session = epic._currentRoll = Object.assign(new EpicRoll(), {
        rollData: data, rollOptions: data.options, type: data.type, contestants: [], _results: {}, results: []
      });
      session.promise = new Promise(resolve => { session.resolve = resolve; });
    }
  }};
  const calls = [], sockets = {}, emitted = [];
  const flash = { calculateGroupRoll(config) {
    assert.equal(config.method, 3);
    assert.equal(config.rollKey, expectedKey);
    calls.push(config);
    // Like Flash: the best bonus among `actors` leads, first on a tie.
    const best = config.actors.reduce((a, b) => (b.system.abilities.san.mod > a.system.abilities.san.mod ? b : a));
    return { success: true, details: { leaderActorId: best.id } };
  }};
  const game = {
    user: { isGM: true, id: "gm" }, users: [], actors: new Map(actors.map(a => [a.id, a])),
    modules: new Map([["flash-rolls-5e", { active: true, api: flash }], ["epic-rolls-5e", { active: true }]]),
    settings: { get: (_, key) => ({ epicRollBanner: "", "group-roll-result-mode": 3,
      "public-player-roll-messages": true, "group-roll-npc-hidden": true })[key] },
    i18n: { localize: key => key },
    socket: { on: (name, fn) => { sockets[name] = fn; }, emit: (name, data) => emitted.push([name, data]) }
  };
  const register = (key, fn) => { hooks[key] = fn; };
  const patchDialogs = vm.runInNewContext(source + '\npatchFlashDialogs', {
    Hooks: { on: register, once: register }, game, canvas: { tokens: new Map() },
    console: { info: message => logs.push(message), error: (...args) => errors.push(args) },
    document: { documentElement: { style: { setProperty() {}, removeProperty() {} }, classList: { remove() {} } } },
    CONFIG: { ChatMessage: { modes: { public: {} } }, Dice: { D20Roll: { ADV_MODE: { ADVANTAGE: 1, DISADVANTAGE: -1 } } } },
    CONST: { DICE_ROLL_MODES: { PUBLIC: "publicroll" }, DOCUMENT_OWNERSHIP_LEVELS: { LIMITED: 1 } },
    ui: { EpicRolls5e: epic, notifications: { error: msg => errors.push(msg) } },
    foundry: { applications: { api: { DialogV2 }, handlebars: { renderTemplate: () => "" } }, utils: { randomID: () => "id" } },
    fromUuidSync: uuid => actors.find(a => a.uuid === uuid),
    Roll: { fromData: data => ({ ...data, toJSON: () => data, render: () => "" }) },
    ChatMessage: { create: card => cards.push(card) }
  });
  hooks.ready();
  const app = {
    constructor: { initConfiguration() {} }, _finalizeRolls() {}, options: {}, actors,
    message: { rollMode: mode }, rollTypeString: "abilitycheck", rollKey: "san",
    rolls: [{ options: { target: 12 } }], close: options => closes.push(options.dnd5e.submitted)
  };
  return { patchDialogs, hooks, app, game, epic, actors, logs, dialogs, closes, cards, requests, errors, calls, sockets, emitted };
}

test("the leader can pass the lead to the next best bonus", async () => {
  const f = fixture("public", "epic");
  f.hooks.renderApplicationV2(f.app);
  const done = f.app.close(submitted);
  await new Promise(resolve => setImmediate(resolve));
  const options = f.requests[0].options.kgFlash;
  assert.deepEqual([...options.ranking], ["Actor.Bo", "Actor.Jacques"]);
  assert.equal(options.leader, "Actor.Bo");
  const session = f.epic._currentRoll;
  const card = uuid => ({ dataset: { uuid }, querySelector: () => null });
  // Before the pass, Jacques cannot roll ahead of the leader.
  await session.roll({ currentTarget: { closest: () => card("Actor.Jacques") } });
  assert.equal(session.results.length, 0);
  f.sockets["module.kg-qol"]({ action: "epicPassLead", session: "other", uuid: "Actor.Bo" });
  assert.equal(options.leader, "Actor.Bo");
  f.sockets["module.kg-qol"]({ action: "epicPassLead", session: options.session, uuid: "Actor.Bo" });
  assert.equal(options.leader, "Actor.Jacques");
  assert.deepEqual([...options.passed], ["Actor.Bo"]);
  await session.roll({ currentTarget: { closest: () => card("Actor.Jacques") } });
  await session.roll({ currentTarget: { closest: () => card("Actor.Bo") } });
  await done;
  assert.deepEqual(f.errors, []);
  assert.equal(f.cards.length, 1);
  // The chat card scores Jacques as the only leader candidate; Bo still counts as help.
  const last = f.calls.at(-1);
  assert.deepEqual(last.actors.map(a => a.id), ["Jacques"]);
  assert.deepEqual(last.rollResults.map(r => r.actorId), ["Bo", "Jacques"]);
});

test("public Sanity with Leader with Help produces one completed Epic 7 card", async () => {
  const f = fixture("public", "epic");
  f.hooks.renderRollConfigurationDialog(f.app);
  f.hooks.renderApplicationV2(f.app);
  const done = f.app.close(submitted);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.closes, [false]);
  assert.equal(f.dialogs.length, 1);
  assert.equal(f.requests[0].type, "check.san");
  assert.equal(f.requests[0].options.kgFlash.leader, "Actor.Bo");
  for (const actor of f.actors) {
    const card = { dataset: { uuid: actor.uuid }, querySelector: () => null };
    await f.epic._currentRoll.roll({ currentTarget: { closest: () => card } });
    assert.deepEqual(f.errors, []);
  }
  await done;
  assert.deepEqual(f.errors, []);
  assert.equal(f.cards.length, 1);
  assert.equal(f.cards[0].flags["flash-rolls-5e"].rollData.results.length, 2);
});

for (const mode of ["gm", "gmroll", "blind", "blindroll", "self", "selfroll", "playerchoice", "unknown", undefined]) {
  test("Flash keeps mode " + mode, async () => {
    const f = fixture(mode);
    f.hooks.renderApplicationV2(f.app);
    await f.app.close(submitted);
    assert.deepEqual(f.closes, [true]);
    assert.equal(f.dialogs.length, 0);
    assert.ok(f.logs.some(l => l.includes("not explicitly public")));
  });
}

for (const [reason, change] of [
  ["hidden participant", f => { f.actors[1].token = { hidden: true }; }],
  ["duplicate actor", f => { f.app.actors = [f.actors[0], f.actors[0]]; }],
  ["restricted message", f => { f.app.message.data = { whisper: ["gm"] }; }],
  ["existing group", f => { f.app.options.groupRollId = "existing"; }],
  ["Midi workflow", f => { f.app.options.fromMidiWorkflow = true; }],
  ["missing dispatch", f => { delete f.epic.Socket.dispatchEpicRoll; }],
  ["missing roll key", f => { delete f.app.rollKey; }],
  ["unsupported roll", f => { f.app.rollTypeString = "deathsave"; }]
]) test(reason, async () => {
  const f = fixture("publicroll");
  change(f);
  f.hooks.renderApplicationV2(f.app);
  await f.app.close(submitted);
  assert.deepEqual(f.closes, [true]);
  assert.equal(f.dialogs.length, 0);
  assert.ok(f.logs.some(l => l.includes(reason)));
});

for (const choice of ["flash", null]) test("legacy public with choice " + choice, async () => {
  const f = fixture("publicroll", choice);
  f.app.rollKey = null;
  f.app.config = { ability: "san" };
  f.game.users.push({ active: true, isGM: false });
  f.actors[0].testUserPermission = () => false;
  f.hooks.renderApplicationV2(f.app);
  await f.app.close(submitted);
  assert.match(f.dialogs[0].content, /Flash would hide/);
  assert.equal(f.dialogs[0].buttons[1].default, true);
  assert.deepEqual(f.closes, [choice === "flash"]);
  assert.equal(f.requests.length, 0);
});

test("contested requests preserve hidden and private safeguards", async () => {
  const f = fixture("public");
  let normal = 0;
  const dialog = { id: "flash5e-contested-roll-dialog", _executeContestedRolls() { normal++; } };
  const actors = f.actors.map(actor => ({ actor, rollType: "abilitycheck:san" }));
  f.hooks.renderApplicationV2(dialog);
  await dialog._executeContestedRolls({ actors, rollMode: "blind" });
  f.actors[1].token = { hidden: true };
  await dialog._executeContestedRolls({ actors, rollMode: "public" });
  assert.equal(f.dialogs.length, 0);
  f.actors[1].token.hidden = false;
  await dialog._executeContestedRolls({ actors, rollMode: "public" });
  assert.equal(f.dialogs.length, 1);
  assert.equal(normal, 3);
});

test("direct Flash requests are logged locally without modifying chat", () => {
  const f = fixture("public");
  const data = { results: [{}, {}] };
  const message = { flags: { "flash-rolls-5e": { isGroupRoll: true, rollData: data } } };
  f.hooks.createChatMessage(message, {}, "gm");
  f.hooks.createChatMessage(message, {}, "other");
  data.allRolled = true;
  f.hooks.createChatMessage(message, {}, "gm");
  assert.equal(f.logs.filter(l => l.includes("posted a group request")).length, 1);
  assert.equal(f.requests.length, 0);
  assert.equal(f.dialogs.length, 0);
});

for (const [mode, choice, offers, kept] of [
  ["public", "flash", 1, true],
  ["publicroll", null, 1, false],
  ["gmroll", "epic", 0, true],
  ["blind", "epic", 0, true],
  ["playerchoice", "epic", 0, true],
  [undefined, "epic", 0, true]
]) test("Flash result without render hooks: Dexterity save " + mode, async () => {
  const f = fixture(mode, choice);
  const result = { rolls: f.app.rolls, message: { rollMode: mode } };
  const helper = { async triggerRollDialog() { return result; } };
  f.patchDialogs(helper);
  f.patchDialogs(helper);
  const response = await helper.triggerRollDialog(null, {}, { rollMode: "public" },
    { actors: f.actors, rollTypeString: "savingthrow", rollKey: "dex" });
  assert.equal(f.dialogs.length, offers);
  assert.equal(response === result, kept);
  assert.equal(response.rolls.length, Number(kept));
  assert.equal(f.requests.length, 0);
});

test("Flash result and both render hooks show a single chooser", async () => {
  const f = fixture("public");
  const helper = { async triggerRollDialog(_cls, config) {
    f.app.config = config;
    f.hooks.renderRollConfigurationDialog(f.app);
    f.hooks.renderApplicationV2(f.app);
    await f.app.close(submitted);
    return f.app;
  }};
  f.patchDialogs(helper);
  await helper.triggerRollDialog(null, {}, f.app.message, f.app);
  assert.equal(f.dialogs.length, 1);
  assert.deepEqual(f.closes, [true]);
});

test("Epic takes over a Dexterity save before Flash processes its result", async () => {
  const f = fixture("public", "epic", "dex");
  const helper = { async triggerRollDialog() { return { rolls: f.app.rolls, message: f.app.message }; } };
  f.patchDialogs(helper);
  const response = helper.triggerRollDialog(null, {}, f.app.message,
    { actors: f.actors, rollKey: "dex", rollTypeString: "savingthrow" });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.errors, []);
  assert.equal(f.requests[0].type, "save.dex");
  assert.equal(f.requests.length, 1);
  f.epic._currentRoll.resolve({ canceled: true });
  assert.equal((await response).rolls.length, 0);
});

for (const [initial, selection, expected, offers] of [
  ["publicroll", null, "public", 1],
  ["publicroll", "playerchoice", "playerchoice", 0],
  ["publicroll", "gm", "gm", 0],
  ["publicroll", "blind", "blind", 0],
  ["publicroll", "self", "self", 0],
  ["playerchoice", null, "playerchoice", 0],
  ["gmroll", null, "gm", 0],
  [undefined, null, "playerchoice", 0]
]) test("v14 Flash mode field " + initial + " with selection " + selection, async () => {
  const f = fixture("public");
  class FlashDialog {
    async _prepareConfigurationContext(context) {
      context.fields = [{ name: "rollMode", value: "publicroll",
        options: ["playerchoice", "public", "gm", "blind", "self"].map(value => ({ value })) }];
      return context;
    }
  }
  const helper = { async triggerRollDialog(DialogClass, config, message) {
    const app = Object.assign(new DialogClass(), { config, message });
    const selected = async () => {
      const [field] = (await app._prepareConfigurationContext({})).fields;
      return (field.options.find(o => o.value === field.value) ?? field.options[0]).value;
    };
    message.rollMode = await selected();
    if (selection) {
      assert.equal(message.rollMode, "public");
      message.rollMode = selection;
      message.rollMode = await selected();
    }
    return { rolls: f.app.rolls, message };
  }};
  f.patchDialogs(helper);
  const result = await helper.triggerRollDialog(FlashDialog, {}, { rollMode: initial },
    { actors: f.actors, rollKey: "dex", rollTypeString: "savingthrow" });
  assert.equal(result.message.rollMode, expected);
  assert.equal(f.dialogs.length, offers);
});
