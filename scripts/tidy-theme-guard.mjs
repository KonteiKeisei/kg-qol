// Tidy theme rule guard (1.12.34).
//
// Tidy 5e Sheets keeps each open sheet's theme colours as a rule in <style id="tidy5e-sheets-quadrone-theme-settings">.
// Every time a sheet redraws (any change to its actor or item), Tidy deletes that rule and inserts it again, even
// when the text is the same. Any change to a style rule makes the browser re-check the style of every element on
// the page, not just the sheet's: measured at about 80 ms on a game page, once per redraw of every open Tidy sheet.
//
// This holds Tidy's deletes and inserts on that one stylesheet until the current script finishes (a microtask),
// then applies only real changes. A rule that is deleted and inserted again with the same text is left alone.
// While changes are held, reading the stylesheet's rules gives the list as if they had already happened, so Tidy's
// own lookups see what they expect. A rule that comes back unchanged keeps its old place in the list instead of
// moving to the top; Tidy's rules each target their own sheet, so their order does not change what they do.

const MODULE_ID = "kg-qol";
const TAG_ID = "tidy5e-sheets-quadrone-theme-settings";

function rulesGetter(SheetClass) {
  for (let p = SheetClass?.prototype; p; p = Object.getPrototypeOf(p)) {
    const d = Object.getOwnPropertyDescriptor(p, "cssRules");
    if (d?.get) return d.get;
  }
  return null;
}

/**
 * Hold rule changes on one stylesheet and skip delete-then-insert pairs that change nothing.
 * @returns {boolean} true when the guard was added
 */
export function guardStyleSheet(sheet, { SheetClass = globalThis.CSSStyleSheet, queue = queueMicrotask, onError } = {}) {
  if (!sheet || sheet._kgThemeGuard || !SheetClass) return false;
  const proto = SheetClass.prototype;
  const realDelete = proto.deleteRule;
  const realInsert = proto.insertRule;
  const realRules = rulesGetter(SheetClass);
  if (typeof realDelete !== "function" || typeof realInsert !== "function" || !realRules) return false;

  const stats = { held: 0, skipped: 0, deleted: 0, inserted: 0 };
  let list = null;      // the rule list as it reads while changes are held: { rule } or { text, rule (parsed copy) }
  let removed = null;   // real rules taken out while held

  const scratch = () => new SheetClass();
  const realList = () => Array.from(realRules.call(sheet));

  function hold() {
    if (list) return;
    list = realList().map((rule) => ({ rule, real: true }));
    removed = [];
    queue(flush);
  }

  function flush() {
    const target = list;
    const gone = removed;
    list = removed = null;
    if (!target) return;
    try {
      // A new rule whose text matches a rule taken out this round brings that rule back instead.
      for (const entry of target) {
        if (entry.real) continue;
        const i = gone.findIndex((rule) => rule.cssText === entry.rule.cssText);
        if (i < 0) continue;
        entry.rule = gone[i];
        entry.real = true;
        entry.text = undefined;
        gone.splice(i, 1);
        stats.skipped++;
      }
      // Delete what is really gone, last first so earlier positions stay right.
      const now = realList();
      const at = gone.map((rule) => now.indexOf(rule)).filter((i) => i >= 0).sort((a, b) => b - a);
      for (const i of at) { realDelete.call(sheet, i); stats.deleted++; }
      // Insert what is really new, each after the kept rule it followed.
      let pos = 0;
      for (const entry of target) {
        if (entry.real) {
          const i = realList().indexOf(entry.rule);
          if (i >= 0) pos = i + 1;
          continue;
        }
        realInsert.call(sheet, entry.text, Math.min(pos, realList().length));
        pos++;
        stats.inserted++;
      }
    } catch (err) {
      onError?.(err);
    }
  }

  Object.defineProperty(sheet, "deleteRule", {
    configurable: true, writable: true,
    value: function deleteRule(index) {
      hold();
      const i = Number(index) >>> 0;
      if (i >= list.length) {
        if (globalThis.DOMException) throw new DOMException(`Failed to execute 'deleteRule': index ${index} is out of range`, "IndexSizeError");
        throw new RangeError(`deleteRule index ${index} is out of range`);
      }
      const [entry] = list.splice(i, 1);
      if (entry.real) removed.push(entry.rule);
      stats.held++;
    }
  });

  Object.defineProperty(sheet, "insertRule", {
    configurable: true, writable: true,
    value: function insertRule(text, index = 0) {
      hold();
      const i = Number(index) >>> 0;
      if (i > list.length) {
        if (globalThis.DOMException) throw new DOMException(`Failed to execute 'insertRule': index ${index} is out of range`, "IndexSizeError");
        throw new RangeError(`insertRule index ${index} is out of range`);
      }
      const copy = scratch();
      realInsert.call(copy, String(text), 0); // throws on bad CSS, as the real call would
      list.splice(i, 0, { text: String(text), rule: realRules.call(copy)[0], real: false });
      stats.held++;
      return i;
    }
  });

  for (const name of ["cssRules", "rules"]) {
    Object.defineProperty(sheet, name, {
      configurable: true,
      get() { return list ? list.map((entry) => entry.rule) : realRules.call(sheet); }
    });
  }

  Object.defineProperty(sheet, "_kgThemeGuard", { configurable: true, value: { stats, flush: () => flush() } });
  return true;
}

let enabled = false;
function guardTidyTag() {
  if (!enabled) return;
  const sheet = document.getElementById(TAG_ID)?.sheet;
  if (!sheet || sheet._kgThemeGuard) return;
  if (guardStyleSheet(sheet, { onError: (err) => console.warn(`${MODULE_ID} | Tidy theme guard`, err) })) {
    console.log(`${MODULE_ID} | Tidy theme guard on`);
  }
}

Hooks.once("init", () => {
  game.settings?.register?.(MODULE_ID, "tidyThemeGuard", {
    name: "Faster Tidy sheet redraws",
    hint: "Tidy 5e rewrites each open sheet's theme colours on every redraw, which makes the browser re-check the whole page. This skips the rewrite when the colours did not change. Turn off if sheet colours stop updating. Reload to apply.",
    scope: "client", config: true, type: Boolean, default: true, requiresReload: true
  });
  try { enabled = game.settings?.get?.(MODULE_ID, "tidyThemeGuard") !== false; } catch { enabled = true; }
});

Hooks.once("setup", guardTidyTag);
Hooks.once("ready", guardTidyTag);
// The tag may be added late; checking again costs one lookup.
Hooks.on("renderApplicationV2", guardTidyTag);
