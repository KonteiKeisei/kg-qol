import test from "node:test";
import assert from "node:assert/strict";

globalThis.Hooks = { once() {} };
const { patchVehicleSheet } = await import("../scripts/tidy-vehicle-fix.mjs");

// Same shape as Tidy's classes: the base saves, the vehicle sheet calls a method nobody defines.
function classes() {
  class Base {
    _onChangeForm(formConfig, event) { return ["base", this, formConfig, event]; }
  }
  class Vehicle extends Base {
    _onChangeForm(formConfig, event) {
      const input = event.target;
      const { area } = input.closest("[data-area]")?.dataset ?? {};
      const { uuid } = input.closest("[data-uuid]")?.dataset ?? {};
      if (area && uuid && input.dataset.name?.startsWith("crewQuantity:")) return ["crew", area, uuid];
      return super._onChangeInputDelta(event);
    }
  }
  return { Base, Vehicle };
}

const change = (name, { area, uuid } = {}) => ({
  target: {
    dataset: name ? { name } : {},
    closest: (s) => (s === "[data-area]" && area ? { dataset: { area } } : s === "[data-uuid]" && uuid ? { dataset: { uuid } } : null)
  }
});

test("currency throws without the patch and reaches the base handler with it", () => {
  const { Vehicle } = classes();
  const sheet = new Vehicle();
  const event = change("system.currency.gp");
  const formConfig = {};
  assert.throws(() => sheet._onChangeForm(formConfig, event), /_onChangeInputDelta is not a function/);
  assert.equal(patchVehicleSheet(Vehicle), true);
  const [handler, self, config, passed] = sheet._onChangeForm(formConfig, event);
  assert.equal(handler, "base");
  assert.ok(self === sheet && config === formConfig && passed === event);
});

test("fields with no data-name reach the base handler", () => {
  const { Vehicle } = classes();
  patchVehicleSheet(Vehicle);
  assert.equal(new Vehicle()._onChangeForm({}, change())[0], "base");
});

test("crew quantities stay with Tidy's own code", () => {
  const { Vehicle } = classes();
  patchVehicleSheet(Vehicle);
  const event = change("crewQuantity:abc", { area: "crew", uuid: "Actor.abc" });
  assert.deepEqual(new Vehicle()._onChangeForm({}, event), ["crew", "crew", "Actor.abc"]);
});

test("the base class is untouched, and patching twice does nothing more", () => {
  const { Base, Vehicle } = classes();
  const base = Base.prototype._onChangeForm;
  assert.equal(patchVehicleSheet(Vehicle), true);
  assert.equal(patchVehicleSheet(Vehicle), false);
  assert.equal(Base.prototype._onChangeForm, base);
});

test("a fixed Tidy, or no vehicle sheet, is left alone", () => {
  const { Base } = classes();
  class Fixed extends Base {
    _onChangeForm(formConfig, event) { return super._onChangeForm(formConfig, event); }
  }
  const fixed = Fixed.prototype._onChangeForm;
  assert.equal(patchVehicleSheet(Fixed), false);
  assert.equal(Fixed.prototype._onChangeForm, fixed);
  assert.equal(patchVehicleSheet(class extends Base {}), false);
  assert.equal(patchVehicleSheet(undefined), false);
});
