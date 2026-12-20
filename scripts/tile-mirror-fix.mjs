// Mirrored tiles on Foundry v14: keep the frame on the image (1.12.36).
//
// In v14 a tile's x/y is its anchor point. Core draws the frame (outline, grab area, hit box) from the anchor
// as if the tile were never mirrored, but draws the image mirrored around that same point. So on a mirrored
// axis the image sits at "1 - anchor" while the frame sits at "anchor". Only anchor 0.5 makes them agree.
// Core's own v14 migration keeps mirrored tiles at 0.5 for this reason and gives unmirrored ones anchor 0.
//
// Mass Edit's H (and V) flip, used by Baileywiki Scenescapes, keeps the frame where it was and sets the
// anchor to 1 - anchor. On an anchor-0 tile that gives anchor 1, and the image jumps one tile width away
// from its frame. Mass Edit's flip code is private inside its bundle, so this works on the saved data:
//   - A flip as it saves (create or update that makes a scale negative): the anchor on that axis becomes 0.5
//     and x/y move so the tile stays centered where Mass Edit put the frame. The tile flips in place.
//   - Tiles flipped the old way, on scene load (active GM only): the anchor becomes 0.5 and x/y move so the
//     image stays exactly where it is drawn now. Only the frame moves, onto the image.
// World setting "Keep mirrored tile frames on the image" turns both off.

const MODULE_ID = "kg-qol";
const SETTING = "tileMirrorFix";
const OPTION = "kgMirrorFix";

const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Plain numbers for the geometry, from a TileDocument or its source data. */
export function tileGeometry(doc) {
  const t = doc?.texture ?? {};
  return {
    x: num(doc?.x, 0), y: num(doc?.y, 0),
    width: Math.max(0, num(doc?.width, 0)), height: Math.max(0, num(doc?.height, 0)),
    rotation: num(doc?.rotation, 0),
    anchorX: num(t.anchorX, 0.5), anchorY: num(t.anchorY, 0.5),
    scaleX: num(t.scaleX, 1), scaleY: num(t.scaleY, 1)
  };
}

function offsetFromAnchor(g, ax, ay) {
  const a = (g.rotation * Math.PI) / 180;
  const dx = (0.5 - ax) * g.width;
  const dy = (0.5 - ay) * g.height;
  return { x: Math.cos(a) * dx - Math.sin(a) * dy, y: Math.sin(a) * dx + Math.cos(a) * dy };
}

/** Center of the frame core draws (and Mass Edit computes): mirroring ignored. */
export function frameCenter(g) {
  const o = offsetFromAnchor(g, g.anchorX, g.anchorY);
  return { x: g.x + o.x, y: g.y + o.y };
}

/** Center of the image core draws: on a mirrored axis the anchor acts as 1 - anchor. */
export function imageCenter(g) {
  const o = offsetFromAnchor(g, g.scaleX < 0 ? 1 - g.anchorX : g.anchorX, g.scaleY < 0 ? 1 - g.anchorY : g.anchorY);
  return { x: g.x + o.x, y: g.y + o.y };
}

/** True when a mirrored axis has an anchor other than 0.5, so frame and image disagree. */
export function isMisaligned(g) {
  return (g.scaleX < 0 && g.anchorX !== 0.5) || (g.scaleY < 0 && g.anchorY !== 0.5);
}

/**
 * The change that centers the anchor on each mirrored axis, or null when nothing needs it.
 * keep "frame": the tile ends up where the frame was. keep "image": where the image was drawn.
 */
export function centeredFix(g, keep = "frame") {
  if (!isMisaligned(g)) return null;
  const c = keep === "image" ? imageCenter(g) : frameCenter(g);
  const anchorX = g.scaleX < 0 ? 0.5 : g.anchorX;
  const anchorY = g.scaleY < 0 ? 0.5 : g.anchorY;
  const o = offsetFromAnchor(g, anchorX, anchorY);
  return { x: Math.round(c.x - o.x), y: Math.round(c.y - o.y), anchorX, anchorY };
}

// Update changes can be nested ({texture: {scaleX}}) or dotted ("texture.scaleX").
function readChange(changes, path) {
  if (path in changes) return changes[path];
  let v = changes;
  for (const k of path.split(".")) { if (v == null || typeof v !== "object") return undefined; v = v[k]; }
  return v;
}
function writeChange(changes, path, value) {
  delete changes[path];
  const keys = path.split(".");
  let o = changes;
  for (const k of keys.slice(0, -1)) { if (o[k] == null || typeof o[k] !== "object") o[k] = {}; o = o[k]; }
  o[keys.at(-1)] = value;
}

/**
 * For a tile update: when it flips a scale sign and leaves the tile misaligned, rewrite x/y and the anchors in
 * `changes` so the tile flips in place. Returns the fix applied, or null.
 */
export function fixFlipChanges(doc, changes) {
  const before = tileGeometry(doc);
  const pick = (path, fallback) => num(readChange(changes, path), fallback);
  const after = {
    ...before,
    x: pick("x", before.x), y: pick("y", before.y),
    width: pick("width", before.width), height: pick("height", before.height),
    rotation: pick("rotation", before.rotation),
    anchorX: pick("texture.anchorX", before.anchorX), anchorY: pick("texture.anchorY", before.anchorY),
    scaleX: pick("texture.scaleX", before.scaleX), scaleY: pick("texture.scaleY", before.scaleY)
  };
  const flipped = Math.sign(after.scaleX) !== Math.sign(before.scaleX) || Math.sign(after.scaleY) !== Math.sign(before.scaleY);
  if (!flipped) return null;
  const fix = centeredFix(after, "frame");
  if (!fix) return null;
  writeChange(changes, "x", fix.x);
  writeChange(changes, "y", fix.y);
  writeChange(changes, "texture.anchorX", fix.anchorX);
  writeChange(changes, "texture.anchorY", fix.anchorY);
  return fix;
}

/** Updates that line up every misaligned tile in a scene, keeping each image where it is drawn. */
export function sceneFixes(tiles) {
  const updates = [];
  for (const doc of tiles ?? []) {
    const fix = centeredFix(tileGeometry(doc), "image");
    if (fix) updates.push({ _id: doc.id, x: fix.x, y: fix.y, texture: { anchorX: fix.anchorX, anchorY: fix.anchorY } });
  }
  return updates;
}

let enabled = false;

async function convertScene(scene) {
  if (!enabled || !scene || !game.users?.activeGM?.isSelf) return;
  const updates = sceneFixes(scene.tiles);
  if (!updates.length) return;
  try {
    await scene.updateEmbeddedDocuments("Tile", updates, { [OPTION]: true, animate: false });
    const msg = `KG QoL: lined up the frames of ${updates.length} flipped tile(s) on "${scene.name}". The images did not move.`;
    ui.notifications?.info(msg);
    console.log(`${MODULE_ID} | ${msg}`, updates.map((u) => u._id));
  } catch (err) {
    ui.notifications?.error(`KG QoL: could not line up flipped tiles on "${scene.name}": ${err.message}`);
    console.error(`${MODULE_ID} | mirrored tile fix`, err);
  }
}

Hooks.once("init", () => {
  game.settings?.register?.(MODULE_ID, SETTING, {
    name: "Keep mirrored tile frames on the image",
    hint: "Foundry v14 draws a mirrored tile's frame and image apart unless its anchor is centered, which Mass Edit's H/V flip (Scenescapes) breaks. Flips are saved with a centered anchor so the tile flips in place, and tiles flipped the old way are lined up when a scene loads (the image stays put). Reload to apply.",
    scope: "world", config: true, type: Boolean, default: true, requiresReload: true
  });
  try { enabled = game.settings?.get?.(MODULE_ID, SETTING) !== false; } catch { enabled = true; }
  if ((game.release?.generation ?? 0) < 14) enabled = false;
  if (!enabled) return;

  Hooks.on("preCreateTile", (doc, data, options) => {
    if (options?.[OPTION]) return;
    const fix = centeredFix(tileGeometry(doc), "frame");
    if (fix) doc.updateSource({ x: fix.x, y: fix.y, texture: { anchorX: fix.anchorX, anchorY: fix.anchorY } });
  });

  Hooks.on("preUpdateTile", (doc, changes, options) => {
    if (options?.[OPTION]) return;
    fixFlipChanges(doc, changes);
  });

  Hooks.on("canvasReady", (canvas) => { convertScene(canvas.scene); });
});
