// Levels - Volumetric Templates: always on, volume percentage 1.
//
// Checked on every load (not only once like the Monk's preset):
// - The active GM sets "Enable Volumetric Templates by default" (3dtemplatedefault) on and "Volume
//   Percentage" (volPercent) to 1 when they are anything else.
// - Every client turns the volumetric toggle in the template tools on for this session if it is off.
//   (The module reads its default only at init, so a setting changed this load would otherwise wait
//   for the next one.)
// Checked against Levels - Volumetric Templates 3.0.1, whose LevelsVolumetricTemplates object is a
// top-level `let` in a classic script: reachable by name, not on globalThis.

const MODULE_ID = "kg-qol";
const VT = "levelsvolumetrictemplates";
const WORLD = { "3dtemplatedefault": true, volPercent: 1 };

Hooks.once("ready", async () => {
  if (!game.modules.get(VT)?.active) return;

  const writer = game.users.activeGM ?? (game.user.isGM ? game.user : null);
  if (game.user.isGM && writer?.id === game.user.id) {
    for (const [key, value] of Object.entries(WORLD)) {
      if (!game.settings.settings.has(`${VT}.${key}`)) continue;
      try {
        if (game.settings.get(VT, key) !== value) {
          await game.settings.set(VT, key, value);
          console.log(`${MODULE_ID} | Volumetric Templates: set ${key} to ${value}.`);
        }
      } catch (err) {
        console.warn(`${MODULE_ID} | Could not set Volumetric Templates setting "${key}".`, err);
      }
    }
  }

  let vt;
  try { vt = LevelsVolumetricTemplates; } catch { vt = null; } // eslint-disable-line no-undef
  if (vt?.tools && !vt.tools.toggleVolumetric) {
    vt.tools.toggleVolumetric = true;
    ui.controls?.render();
  }
});
