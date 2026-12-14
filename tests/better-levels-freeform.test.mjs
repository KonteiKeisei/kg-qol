import assert from "node:assert/strict";
import test from "node:test";
import { registerFreeformStairs } from "../scripts/better-levels-freeform.mjs";

const tool = "kg-qol-freeform-stair";

function setup({ gridless = true, gm = true, hasDestination = true } = {}) {
  class RegionLayer {
    placeables = [];
    releaseAll() { this.released = true; }
    clearPreviewContainer() { this.cleared = true; }
    _canDragLeftStart() { return true; }
    _createDragPreviewData() { return { name: "Ordinary Region" }; }
    _createDragShapeData() { return { type: "polygon", hole: true }; }
    async _commitDragLeftDrop() { this.normalCommit = true; }
  }
  const hooks = new Map();
  const written = [];
  const notices = [];
  const level = { id: "lower" };
  const destination = { id: "chosen-upper" };
  const scene = { async createEmbeddedDocuments(type, regions, options) {
    written.push({ type, regions, options });
    return regions;
  } };
  const layer = new RegionLayer();
  globalThis.foundry = { canvas: { layers: { RegionLayer } }, utils: { randomID: () => "behavior12345678" } };
  globalThis.canvas = { scene, grid: { isGridless: gridless }, level, regions: layer };
  globalThis.game = { activeTool: tool, user: { isGM: gm } };
  globalThis.ui = { notifications: { info() {}, warn: (message) => notices.push(message) } };
  globalThis.Hooks = { on: (name, callback) => hooks.set(name, callback) };
  let mode = "stair";
  const methods = {
    getLevels: () => [level, destination],
    resolveStairDestinationLevel: () => hasDestination ? destination : null,
    activeCreateMode: () => mode,
    async cancelCreateMode() { mode = null; },
    stairConfig: (from, to) => ({
      name: "Stair", levels: [from.id, to.id], elevation: { bottom: 0, top: 10, topInclusive: true }
    }),
    async resetStairPlacementDestination() {}
  };
  registerFreeformStairs(async () => methods);
  const controls = { regions: { tools: { polygon: { order: 6, creation: true, visible: true } } } };
  hooks.get("getSceneControlButtons")(controls);
  return { layer, written, notices, definition: controls.regions.tools[tool] };
}

test("freeform places one Region with the traced polygon and linked floors", async () => {
  const { layer, written, definition } = setup();
  await definition.onChange({}, true);
  assert.equal(layer._canDragLeftStart(game.user, {}), true);

  const polygon = { type: "polygon", points: [150, 90, 262, 117, 218, 229, 182, 170, 121, 154] };
  const event = { interactionData: {} };
  assert.deepEqual(layer._createDragPreviewData(event).levels, ["lower", "chosen-upper"]);
  assert.equal(layer._createDragShapeData(event).hole, false);
  assert.equal(event.interactionData.freehand, true);
  event.interactionData.preview = { document: { toObject: () => ({ shapes: [polygon] }) } };

  await layer._commitDragLeftDrop(event);
  assert.equal(layer.cleared, true);
  assert.equal(written.length, 1);
  assert.equal(written[0].type, "Region");
  assert.equal(written[0].options.skipEntityDefaults, true);
  const [stair] = written[0].regions;
  assert.deepEqual(stair.shapes, [polygon]);
  assert.deepEqual(stair.levels, ["lower", "chosen-upper"]);
  assert.deepEqual(stair.behaviors.map((behavior) => [behavior.type, behavior.system.movementActions]), [["changeLevel", []]]);
});

test("the tool leaves ordinary Regions in core and blocks draws without an upper floor", async () => {
  const { layer, notices, definition } = setup({ hasDestination: false });
  await definition.onChange({}, true);
  assert.equal(layer._canDragLeftStart(game.user, {}), false);
  assert.match(notices[0], /below its destination/);
  game.activeTool = "polygon";
  const event = { interactionData: {} };
  assert.equal(layer._canDragLeftStart(game.user, event), true);
  assert.equal(layer._createDragPreviewData(event).name, "Ordinary Region");
  assert.equal(layer._createDragShapeData(event).hole, true);
  await layer._commitDragLeftDrop(event);
  assert.equal(layer.normalCommit, true);
});

test("the new tool is available only to GMs on gridless scenes", () => {
  assert.equal(setup({ gridless: false }).definition, undefined);
  assert.equal(setup({ gm: false }).definition, undefined);
});
