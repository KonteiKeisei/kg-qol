// Ignore game controllers.
//
// Foundry polls connected gamepads every 100 ms and turns any held stick or button into synthetic
// keydown events on window. Headsets, USB sound cards and stream decks often register as gamepads
// through their media buttons, and one that reports a stuck input fires dozens of fake key presses a
// second; each runs every keydown listener (dnd5e's modifier tracking costs about 0.7 ms per press).
// A DMM perf capture on live (2026-11-21) showed ~39 fake presses a second, about 6% of the main thread.
//
// With this on (the default, per device), the browser's gamepad list is reported as empty, so
// Foundry's poller finds nothing to read. Turn it off on a device that really uses a controller.

const MODULE_ID = "kg-qol";

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "ignoreGamepads", {
    name: "Ignore game controllers",
    hint: "Foundry reads game controllers 10 times a second and turns their input into key presses. Headsets and USB audio devices often show up as controllers and can flood it with fake presses. Turn this off only on a device where you actually play with a controller.",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true
  });
  if (!game.settings.get(MODULE_ID, "ignoreGamepads") || typeof navigator?.getGamepads !== "function") return;
  try {
    Object.defineProperty(navigator, "getGamepads", { value: () => [], configurable: true, writable: true });
  } catch (err) {
    console.warn(`${MODULE_ID} | Could not hide game controllers from Foundry.`, err);
  }
});
