import { registerFreeformStairs } from "./better-levels-freeform.mjs";

const BETTER_LEVELS = "baileywiki-better-levels";
const OFFSET_CALLERS = /[/\\]modules[/\\]baileywiki-better-levels[/\\]scripts[/\\](?:stair-paint|ladder-footprint)\.mjs:\d+:\d+/;
const POSITION_CALLERS = /[/\\]modules[/\\]baileywiki-better-levels[/\\]scripts[/\\](?:stair-paint|ladder-footprint|climb-ladder|stair-pattern|stair-seam-cast)\.mjs:\d+:\d+/;
const patched = new WeakSet();

// Better Levels calls these methods from private ES module functions. Limit the conversion to
// their direct calls so Foundry and other modules keep the normal per-pixel gridless coordinates.
function isBetterLevelsCaller(wrapper, pattern) {
  const stack = new Error().stack;
  if (typeof stack !== "string") return false;
  const frames = stack.split("\n");
  const wrapperFrame = frames.findIndex((frame) => frame.includes(wrapper.name));
  return wrapperFrame >= 0 && pattern.test(frames[wrapperFrame + 1] ?? "");
}

function patchGridlessStairs(prototype) {
  if (!prototype || patched.has(prototype)) return;
  const { getOffset, getTopLeftPoint } = prototype;
  if (typeof getOffset !== "function" || typeof getTopLeftPoint !== "function") return;

  prototype.getOffset = function stairCellOffset(coords) {
    if (Number.isFinite(coords?.x) && Number.isFinite(coords?.y) && coords.elevation === undefined
      && isBetterLevelsCaller(stairCellOffset, OFFSET_CALLERS)) {
      return { i: Math.floor(coords.y / this.sizeY), j: Math.floor(coords.x / this.sizeX) };
    }
    return getOffset.call(this, coords);
  };

  prototype.getTopLeftPoint = function stairCellPosition(coords) {
    if (Number.isFinite(coords?.i) && Number.isFinite(coords?.j) && coords.k === undefined
      && isBetterLevelsCaller(stairCellPosition, POSITION_CALLERS)) {
      return { x: coords.j * this.sizeX, y: coords.i * this.sizeY };
    }
    return getTopLeftPoint.call(this, coords);
  };

  patched.add(prototype);
}

Hooks.once("setup", () => {
  const betterLevels = game.modules.get(BETTER_LEVELS);
  if (game.release?.generation !== 14 || !betterLevels?.active || betterLevels.version !== "2.1.3") return;
  patchGridlessStairs(foundry.grid?.GridlessGrid?.prototype);
  registerFreeformStairs();
});
