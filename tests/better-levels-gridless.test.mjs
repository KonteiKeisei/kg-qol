import assert from "node:assert/strict";
import test from "node:test";
import { compileFunction } from "node:vm";

const moduleId = "baileywiki-better-levels";
let setup;
globalThis.Hooks = { once: (name, callback) => { if (name === "setup") setup = callback; } };
await import("../scripts/better-levels-gridless.mjs");

function loadPatch({ generation = 14, version = "2.1.3", active = true } = {}) {
  class GridlessGrid {
    sizeX = 120;
    sizeY = 120;

    getOffset({ x, y }) { return { i: Math.floor(y), j: Math.floor(x) }; }
    getTopLeftPoint({ i, j }) { return { x: j, y: i }; }
  }
  globalThis.game = { release: { generation }, modules: new Map([[moduleId, { version, active }]]) };
  globalThis.foundry = { grid: { GridlessGrid } };
  setup();
  return new GridlessGrid();
}

function fromScript(script, method, module = moduleId) {
  return compileFunction(`return grid.${method}(point);`, ["grid", "point"], {
    filename: `https://foundry.example/prefix/modules/${module}/scripts/${script}.mjs`
  });
}

const paintOffset = fromScript("stair-paint", "getOffset");
const point = { x: 399.75, y: 248.5 };
const cell = { i: 2, j: 3 };

test("Stair Paint uses scene-sized squares for placement and overlay geometry", () => {
  const grid = loadPatch();
  assert.deepEqual(paintOffset(grid, point), cell);
  assert.deepEqual(paintOffset(grid, { ...point, x: 480 }), { i: 2, j: 4 });
  assert.deepEqual(paintOffset(grid, { x: -1, y: 0 }), { i: 0, j: -1 });
  for (const script of ["stair-paint", "stair-pattern", "stair-seam-cast", "climb-ladder", "ladder-footprint"]) {
    assert.deepEqual(fromScript(script, "getTopLeftPoint")(grid, cell), { x: 360, y: 240 });
  }
  assert.deepEqual(fromScript("ladder-footprint", "getOffset")(grid, point), cell);
});

test("ordinary gridless operations keep Foundry's pixel coordinates", () => {
  const grid = loadPatch();
  const pixel = { i: 248, j: 399 };
  assert.deepEqual(grid.getOffset(point), pixel);
  assert.deepEqual(grid.getTopLeftPoint(pixel), { x: 399, y: 248 });
  assert.deepEqual(fromScript("stair-paint", "getOffset", "another-module")(grid, point), pixel);
  assert.deepEqual(fromScript("climb-teleport", "getOffset")(grid, point), pixel);
  assert.deepEqual(paintOffset(grid, { ...point, elevation: 5 }), pixel);
});

test("the patch only runs on Foundry 14 with the affected Better Levels build active", () => {
  for (const config of [{ generation: 13 }, { version: "2.1.4" }, { active: false }]) {
    assert.deepEqual(paintOffset(loadPatch(config), point), { i: 248, j: 399 });
  }
});
