import test from "node:test";
import assert from "node:assert/strict";

globalThis.Hooks = { once() {}, on() {} };
const { tileGeometry, frameCenter, imageCenter, isMisaligned, centeredFix, fixFlipChanges, sceneFixes } =
  await import("../scripts/tile-mirror-fix.mjs");

const tile = ({ x, y, width, height, rotation = 0, anchorX = 0, anchorY = 0, scaleX = 1, scaleY = 1, id = "t" }) =>
  ({ id, x, y, width, height, rotation, texture: { anchorX, anchorY, scaleX, scaleY } });

// Mass Edit 3.3.9 RectangleUtils.mirror plus the scale flip in transformTile, mirroring around the tile's own center.
function massEditFlip(doc, { mirrorX = false, mirrorY = false } = {}) {
  const r = { x: doc.x, y: doc.y, width: doc.width, height: doc.height, rotation: doc.rotation,
    anchorX: doc.texture.anchorX, anchorY: doc.texture.anchorY };
  const rad = (d) => (d * Math.PI) / 180;
  const off = (q) => {
    const a = rad(q.rotation), dx = (0.5 - q.anchorX) * q.width, dy = (0.5 - q.anchorY) * q.height;
    return { x: Math.cos(a) * dx - Math.sin(a) * dy, y: Math.sin(a) * dx + Math.cos(a) * dy };
  };
  const o0 = off(r);
  const center = { x: r.x + o0.x, y: r.y + o0.y };
  if (mirrorX) { r.rotation = -r.rotation; r.anchorX = 1 - r.anchorX; }
  if (mirrorY) { r.rotation = 180 - (r.rotation - 180); r.anchorY = 1 - r.anchorY; }
  const o1 = off(r);
  const texture = { scaleX: doc.texture.scaleX * (mirrorX ? -1 : 1), scaleY: doc.texture.scaleY * (mirrorY ? -1 : 1),
    anchorX: r.anchorX, anchorY: r.anchorY };
  return { x: center.x - o1.x, y: center.y - o1.y, rotation: r.rotation, texture };
}

const near = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("Jacques's tile from the debug file: frame and image are one tile-width apart", () => {
  const g = tileGeometry(tile({ x: 2406, y: 1557, width: 683, height: 2100, anchorX: 1, scaleX: -1 }));
  assert.equal(isMisaligned(g), true);
  assert.deepEqual(frameCenter(g), { x: 2064.5, y: 2607 });
  assert.deepEqual(imageCenter(g), { x: 2747.5, y: 2607 });
});

test("scene load keeps the image where it is drawn and centers the anchor", () => {
  const jacques = tile({ id: "j", x: 2406, y: 1557, width: 683, height: 2100, anchorX: 1, scaleX: -1 });
  const leonard = tile({ id: "l", x: 1544, y: 1828, width: 863, height: 2164 });
  const chandler = tile({ id: "c", x: 3795, y: 2397, width: 350, height: 977, anchorX: 0.5, anchorY: 0.5, scaleX: -1 });
  const updates = sceneFixes([jacques, leonard, chandler]);
  assert.equal(updates.length, 1);
  const [u] = updates;
  assert.equal(u._id, "j");
  assert.deepEqual(u.texture, { anchorX: 0.5, anchorY: 0 });
  const after = tileGeometry(tile({ x: u.x, y: u.y, width: 683, height: 2100, anchorX: 0.5, anchorY: 0, scaleX: -1 }));
  near(imageCenter(after).x, 2747.5);
  near(frameCenter(after).x, imageCenter(after).x, 0);
  assert.equal(isMisaligned(after), false);
});

test("Mass Edit H flip on an anchor-0 tile: without the fix the image jumps, with it the tile flips in place", () => {
  const doc = tile({ x: 1000, y: 500, width: 600, height: 1800 });
  const before = imageCenter(tileGeometry(doc));
  const changes = massEditFlip(doc, { mirrorX: true });
  assert.equal(changes.texture.anchorX, 1);

  const broken = tileGeometry(tile({ ...changes, width: 600, height: 1800, ...changes.texture }));
  near(imageCenter(broken).x, before.x + 600); // the bug: one width to the right
  near(frameCenter(broken).x, before.x);

  const fix = fixFlipChanges(doc, changes);
  assert.ok(fix);
  const fixed = tileGeometry(tile({ ...changes, width: 600, height: 1800, ...changes.texture }));
  near(imageCenter(fixed).x, before.x);
  near(imageCenter(fixed).y, before.y);
  near(frameCenter(fixed).x, imageCenter(fixed).x, 0);
  assert.equal(changes.texture.anchorX, 0.5);
});

test("dotted change keys are read and replaced with nested ones", () => {
  const doc = tile({ x: 1000, y: 500, width: 600, height: 1800 });
  const flip = massEditFlip(doc, { mirrorX: true });
  const changes = { x: flip.x, y: flip.y, "texture.scaleX": -1, "texture.anchorX": 1 };
  assert.ok(fixFlipChanges(doc, changes));
  assert.equal("texture.anchorX" in changes, false);
  assert.equal(changes.texture.anchorX, 0.5);
  near(imageCenter(tileGeometry(tile({ x: changes.x, y: changes.y, width: 600, height: 1800, anchorX: 0.5, scaleX: -1 }))).x, 1300);
});

test("vertical flip and a rotated tile also flip in place", () => {
  for (const [rotation, axis] of [[0, { mirrorY: true }], [30, { mirrorX: true }], [-45, { mirrorY: true }], [20, { mirrorX: true, mirrorY: true }]]) {
    const doc = tile({ x: 800, y: 900, width: 400, height: 1000, rotation });
    const before = imageCenter(tileGeometry(doc));
    const changes = massEditFlip(doc, axis);
    fixFlipChanges(doc, changes);
    const fixed = tileGeometry(tile({ x: changes.x, y: changes.y, width: 400, height: 1000, rotation: changes.rotation, ...changes.texture }));
    near(imageCenter(fixed).x, before.x);
    near(imageCenter(fixed).y, before.y);
    assert.equal(isMisaligned(fixed), false, `rotation ${rotation}`);
  }
});

test("centered tiles, unflips, moves and unrelated edits are left alone", () => {
  const centered = tile({ x: 1000, y: 500, width: 600, height: 1800, anchorX: 0.5, anchorY: 0.5 });
  const c1 = massEditFlip(centered, { mirrorX: true });
  assert.equal(fixFlipChanges(centered, c1), null);

  const mirrored = tile({ x: 1300, y: 500, width: 600, height: 1800, anchorX: 0.5, scaleX: -1 });
  assert.equal(fixFlipChanges(mirrored, massEditFlip(mirrored, { mirrorX: true })), null); // unflip

  const legacy = tile({ x: 2406, y: 1557, width: 683, height: 2100, anchorX: 1, scaleX: -1 });
  const move = { x: 2500, y: 1600 };
  assert.equal(fixFlipChanges(legacy, move), null);
  assert.deepEqual(move, { x: 2500, y: 1600 });
  assert.equal(fixFlipChanges(legacy, { texture: { scaleX: -1, anchorX: 1 } }), null); // same sign, no flip
  assert.equal(centeredFix(tileGeometry(centered)), null);
});

test("results are whole numbers, as Foundry's tile x and y require", () => {
  const fix = centeredFix(tileGeometry(tile({ x: 2406, y: 1557, width: 683, height: 2101, anchorX: 1, anchorY: 1, scaleX: -1, scaleY: -1 })), "image");
  assert.ok(Number.isInteger(fix.x) && Number.isInteger(fix.y));
});
