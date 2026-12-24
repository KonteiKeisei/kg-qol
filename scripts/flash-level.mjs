// Flash Token Bar 5e (flash-rolls-5e): Alt+click a portrait to go to the token.
//
// A plain click on a portrait only picks it (Flash's own pick; KG QoL's "one pick at a time" applies), and a
// double-click opens the sheet (Flash's own). Alt+click goes to the token: on Foundry 14, if it is on another level,
// that level comes into view with the token selected and centred (Scene#view, the same call a click in Foundry's
// Placeables tab ends in); on its own level, or on Foundry 13, the map pans to it and it is selected. Alt+Shift+click
// keeps the other picks. Someone with no token of their own here goes to the party token they ride in (1.12.38: KG
// Realms and KG Cities parties, or any group token with them as a member). With neither, the click is left to Flash.
// Turn it off in Configure Settings > KG QoL > Flash Token Bar: Alt+click goes to the token.
// History: 1.12.22 switched level on every pick through controlToken (it never fired live); replaced by this.
// Checked against Flash Token Bar 5e 1.30.9 and Foundry 14.371.

const MODULE_ID = "kg-qol";
const FLASH = "flash-rolls-5e";
const BAR = "#flash-rolls-menu, .flash-rolls-menu, #flash5e-sidebar";

const levelOf = (token) => token.document._source.level;

function rowToken(row) {
  if (row.dataset.tokenId) return canvas.tokens?.get(row.dataset.tokenId) ?? null;
  return row.dataset.actorId ? canvas.tokens?.placeables.find((t) => t.actor?.id === row.dataset.actorId) ?? null : null;
}

/** A group's member ids. dnd5e stores rows of { actor }. */
function memberIds(group) {
  const ids = new Set();
  for (const row of group.system?.members ?? []) {
    const a = row?.actor ?? row;
    const id = typeof a === "string" ? a.replace(/^Actor\./, "") : a?.id;
    if (id) ids.add(id);
  }
  return ids;
}

const partyRecord = (actor) => actor.flags?.["kg-cities"]?.party ?? actor.flags?.["kg-realms"]?.party ?? null;

/** The party token an actor rides in on this scene, a KG party before any other group. Retired parties don't count. */
export function partyTokenOf(actorId) {
  if (!actorId) return null;
  const found = (canvas.tokens?.placeables ?? []).filter((t) => t.actor?.type === "group"
    && !partyRecord(t.actor)?.retired
    && (game.user.isGM || !t.document.hidden)
    && memberIds(t.actor).has(actorId));
  return found.find((t) => partyRecord(t.actor)) ?? found[0] ?? null;
}

/**
 * Go to a token: view its level (selected, centred), or pan to it and select it on its own level.
 * @returns {"level"|"pan"|false}
 */
export function goToToken(token, { shift = false } = {}) {
  if (!token || token.destroyed || !canvas.ready || canvas.loading) return false;
  const others = shift ? canvas.tokens.controlled.filter((t) => t !== token).map((t) => t.id) : [];
  const scene = canvas.scene;
  if (((game.release?.generation ?? 13) >= 14) && canvas.level && levelOf(token) && (levelOf(token) !== canvas.level.id)) {
    const level = scene?.levels.get(levelOf(token));
    if (level && scene.availableLevels?.has(level)) {
      scene.view({ level: level.id, controlledTokens: [token.id, ...others], panToken: token.id });
      return "level";
    }
  }
  if (!token.controlled) token.control({ releaseOthers: !shift });
  canvas.animatePan({ x: token.center.x, y: token.center.y, duration: 250 });
  return "pan";
}

function onAltClick(event) {
  if (!event.altKey || (event.button !== 0) || !game.modules.get(FLASH)?.active) return;
  try { if (!game.settings.get(MODULE_ID, "flashClickPans")) return; } catch { return; }
  const row = event.target.closest?.(".actor.drag-wrapper");
  if (!row?.closest(BAR) || event.target.closest("button, .group-toggle")) return;
  const token = rowToken(row) ?? partyTokenOf(row.dataset.actorId);
  if (!token) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  goToToken(token, { shift: event.shiftKey });
}

// Registered at init so it runs before KG QoL's other click handlers (one pick at a time) and Flash's.
Hooks.once("init", () => document.addEventListener("click", onAltClick, true));
