// Flash Token Bar 5e (flash-rolls-5e): picking a token on another level brings that level into view.
//
// Foundry 14 switches the view to a token's level only when the token is controlled with releaseOthers on (a plain
// click on the canvas). Flash's bar adds to the selection (control with releaseOthers off), so a token picked there
// on another level was selected but stayed out of view. Here, a token the bar selects off the viewed level brings
// its level into view, through Foundry's own Scene#view, which redraws the canvas on that level with the token
// still selected and pans to it. Foundry keeps only the selected tokens that are on the new level.
//
// Only the bar's own selections: Flash raises `_ignoreTokenControl` on its window while it selects tokens, so canvas
// clicks and box selections are left to Foundry. Picking several at once (Flash's select all) switches only when
// none of the selected tokens is on the viewed level. Flash's files are not changed.
// Checked against Flash Token Bar 5e 1.30.9 and Foundry 14.371.

const FLASH = "flash-rolls-5e";
const MENU = "flash-rolls-menu";

let picked = null;

Hooks.on("controlToken", (token, controlled) => {
  if (!controlled || ((game.release?.generation ?? 13) < 14)) return;
  if (!game.modules.get(FLASH)?.active) return;
  const menu = foundry.applications.instances?.get(MENU);
  if (!menu?._ignoreTokenControl) return;
  // Flash selects several tokens in one go (select all, group rolls): decide once they are all in.
  if (!picked) {
    picked = [];
    setTimeout(viewPicked, 0);
  }
  picked.push(token);
});

const levelOf = (token) => token.document._source.level;

function viewPicked() {
  const tokens = (picked ?? []).filter((t) => !t.destroyed && t.controlled);
  picked = null;
  if (!tokens.length || !canvas.ready || canvas.loading || !canvas.level) return;
  const viewed = canvas.level.id;
  const token = tokens.at(-1);
  if (levelOf(token) === viewed) return;
  if ((tokens.length > 1) && canvas.tokens.controlled.some((t) => levelOf(t) === viewed)) return;
  const scene = canvas.scene;
  const level = scene?.levels.get(levelOf(token));
  if (!level || !scene.availableLevels?.has(level)) return;
  const others = canvas.tokens.controlled.filter((t) => t !== token).map((t) => t.id);
  scene.view({ level: level.id, controlledTokens: [token.id, ...others], panToken: token.id });
}
