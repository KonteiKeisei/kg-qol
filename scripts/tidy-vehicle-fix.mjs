// Tidy 5e vehicle sheet: fixes "(intermediate value)._onChangeInputDelta is not a function".
//
// Tidy's Quadrone vehicle sheet overrides _onChangeForm for its crew quantity inputs, then hands every
// other field to super._onChangeInputDelta. Only dnd5e's own actor sheet has that method and Tidy's sheets
// don't extend it, so the change throws before it is saved: currency can't be edited at all, with or
// without +/- math.
// Here every other field goes to the parent's _onChangeForm, which does the +/- math and saves, the same
// way Tidy's character sheet works. Crew quantities go to Tidy's own code unchanged.
// Does nothing once Tidy no longer makes that call.
// In Tidy from 13.8.0; still there in 15.0.1. Checked against the code of 13.10.5 and 14.4.2.

const MODULE_ID = "kg-qol";
const MISSING = "_onChangeInputDelta";

/** Patch Tidy's vehicle sheet class if it has the bug. Returns whether it was patched. */
export function patchVehicleSheet(cls) {
  const proto = cls?.prototype;
  if (!proto || !Object.hasOwn(proto, "_onChangeForm")) return false;
  const original = proto._onChangeForm;
  const parent = Object.getPrototypeOf(proto);
  if (!original.toString().includes(MISSING) || typeof parent[MISSING] === "function") return false;
  if (typeof parent._onChangeForm !== "function") return false;

  proto._onChangeForm = function (formConfig, event) {
    const input = event.target;
    const crewQuantity = input?.dataset?.name?.startsWith("crewQuantity:")
      && input.closest("[data-area]")?.dataset.area && input.closest("[data-uuid]")?.dataset.uuid;
    return (crewQuantity ? original : parent._onChangeForm).call(this, formConfig, event);
  };
  return true;
}

// Tidy fills CONFIG.TIDY5E during init, so it is there by setup, before any sheet can open.
Hooks.once("setup", () => {
  if (game.system.id !== "dnd5e" || !game.modules.get("tidy5e-sheet")?.active) return;
  if (patchVehicleSheet(CONFIG.TIDY5E?.applications?.actor?.Tidy5eVehicleSheetQuadrone)) {
    console.log(`${MODULE_ID} | Patched Tidy 5e's vehicle sheet so its fields save.`);
  }
});
