// Indexed world setting lookup (1.12.33).
//
// Core finds a world or user setting by searching every Setting document one by one
// (WorldSettings#getSetting: this.find(s => s.key === key && s.user === user)), and game.settings.get does
// that on every call. Modules that read settings while rendering (Flash Token Bar reads them per actor on
// every bar render) spend tens of milliseconds a render on it.
//
// This keeps a map from key and user to the Setting document, built on first use and dropped whenever the
// collection gains, replaces or loses a document. A setting's key and user never change after it is
// created (only its value does), so the map stays right between those moments. The answer is the same
// document core would find: the first one in collection order.

const MODULE_ID = "kg-qol";
const indexes = new WeakMap(); // WorldSettings collection -> Map

const slot = (key, user) => `${key}\u0000${user}`;

function build(collection) {
  const map = new Map();
  for (const doc of collection.values()) {
    const k = slot(doc.key, doc.user);
    if (!map.has(k)) map.set(k, doc); // first wins, as Array#find does
  }
  indexes.set(collection, map);
  return map;
}

Hooks.once("init", () => {
  game.settings?.register?.(MODULE_ID, "settingsIndex", {
    name: "Faster setting lookups",
    hint: "Finds saved settings through an index instead of searching every one on each read. Turn off if a setting ever seems to ignore a saved value. Reload to apply.",
    scope: "client", config: true, type: Boolean, default: true, requiresReload: true
  });
  try { if (game.settings?.get?.(MODULE_ID, "settingsIndex") === false) return; } catch { /* not registered: index on */ }
  const live = game.settings?.storage?.get?.("world");
  const proto = foundry.documents?.collections?.WorldSettings?.prototype
    ?? (live ? Object.getPrototypeOf(live) : null);
  if (!proto || (typeof proto.getSetting !== "function")) {
    console.warn(`${MODULE_ID} | settings index: WorldSettings#getSetting not found, left as core`);
    return;
  }
  const getSetting = proto.getSetting;
  // A miss is trusted too: most settings are never saved and have no document, and falling back to the
  // search on every miss would keep the cost. Entries only enter a Map through set, which drops the index.
  proto.getSetting = function (key, user = null) {
    const map = indexes.get(this) ?? build(this);
    return map.get(slot(key, user));
  };
  proto.getSetting._kgCoreGetSetting = getSetting;
  // _initialize refills the collection with super.set (Map's own set, past this hook), so it is wrapped too.
  // The index is dropped before and after each change, so a lookup made in the middle never sticks.
  for (const method of ["set", "delete", "clear", "_initialize"]) {
    const original = proto[method];
    if (typeof original !== "function") continue;
    proto[method] = function (...args) {
      indexes.delete(this);
      try { return original.apply(this, args); } finally { indexes.delete(this); }
    };
  }
});
