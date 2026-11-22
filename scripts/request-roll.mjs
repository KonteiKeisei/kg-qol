// Redesigned Monk's TokenBar Request Roll dialog (approved mockup "A: two-column, tabbed").
//
// Swaps Monk's body template for templates/request-roll.hbs and drops its footer, so:
// - "Request with Roll" is gone; one Request button names what it asks for.
// - The DC starts at 10 unless the caller passed one (an item's save DC, a macro, a tile).
// Monk's own code still does all the work. The template keeps the element ids and data-action names
// its listeners and actions use (#monks-tokenbar-savingdc, #savingthrow-rollmode, .request-roll
// .request-option, selectOption, requestRoll, saveMacro, ...), so its request logic is unchanged.
//
// SavingThrowApp is not exposed globally; importing Monk's module file by the same URL returns the same
// module instance the browser already loaded, so the class here is the one Monk's uses.
// Checked against Monk's TokenBar 13.02.

import { actorChoices, createActorPicker } from "./actor-picker.mjs";

const MODULE_ID = "kg-qol";
const TEMPLATE = `modules/${MODULE_ID}/templates/request-roll.hbs`;
const DEFAULT_DC = 10;

let MonksTokenBar = null;

const TAB_LABELS ={ skill: "Skills", save: "Saves", ability: "Checks", dice: "Dice" };
const TAB_ORDER = ["skill", "save", "ability", "dice"];
const SUFFIX = { save: " save", ability: " check" };

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "requestRollRedesign", {
    name: "KG layout for Monk's roll windows",
    hint: "Request Roll gets tabs, one Request button and a DC that starts at 10. Request Roll and Contested Roll pick characters from a searchable list, player characters first, and Contested Roll opened from the token bar starts empty. Turn off to get Monk's original windows back.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true
  });
});

Hooks.once("setup", async () => {
  if (!game.modules.get("monks-tokenbar")?.active || !game.settings.get(MODULE_ID, "requestRollRedesign")) return;
  let SavingThrowApp;
  try {
    ({ SavingThrowApp } = await import(foundry.utils.getRoute("modules/monks-tokenbar/apps/savingthrow.js")));
    ({ MonksTokenBar } = await import(foundry.utils.getRoute("modules/monks-tokenbar/monks-tokenbar.js")));
  } catch (err) {
    console.warn(`${MODULE_ID} | Could not load Monk's TokenBar Request Roll app; leaving its window as it is.`, err);
    return;
  }
  if (!SavingThrowApp?.PARTS?.body || typeof SavingThrowApp.prototype._prepareBodyContext !== "function") {
    console.warn(`${MODULE_ID} | Monk's TokenBar Request Roll app has changed; leaving its window as it is.`);
    return;
  }
  patch(SavingThrowApp);
});

function patch(SavingThrowApp) {
  SavingThrowApp.PARTS = { body: { template: TEMPLATE } };
  SavingThrowApp.DEFAULT_OPTIONS.position = { ...SavingThrowApp.DEFAULT_OPTIONS.position, width: 860 };
  void foundry.applications.handlebars.loadTemplates([TEMPLATE]);

  const prepareBody = SavingThrowApp.prototype._prepareBodyContext;
  SavingThrowApp.prototype._prepareBodyContext = function (context, options) {
    if (!this._kgDcDefaulted) {
      this._kgDcDefaulted = true;
      if (this.dc === undefined || this.dc === null || this.dc === "") this.dc = DEFAULT_DC;
    }
    const result = prepareBody.call(this, context, options) ?? context;
    Object.assign(result, kgContext(this, result));
    return result;
  };

  Hooks.on("renderSavingThrowApp", (app, element) => activate(app, element instanceof HTMLElement ? element : element?.[0]));
}

const requests = (app) => (Array.isArray(app.request) ? app.request : app.request ? [app.request] : []);

function kgContext(app, context) {
  const picked = requests(app);
  const isPicked = (type, key) => picked.some((r) => r?.type === type && r?.key === key);
  const skills = CONFIG.DND5E?.skills ?? {};

  const tabs = new Map();
  const tabFor = (group) => {
    const id = group.id === "misc" ? "save" : group.id;
    if (!tabs.has(id)) tabs.set(id, { id, label: TAB_LABELS[id] ?? game.i18n.localize(group.text || id), options: [] });
    return tabs.get(id);
  };
  for (const group of context.options ?? []) {
    const tab = tabFor(group);
    for (const [key, name] of Object.entries(group.groups ?? {})) {
      const label = game.i18n.localize(name);
      const ability = group.id === "skill" ? skills[key]?.ability : null;
      const opt = { type: group.id, key, label, full: `${label}${SUFFIX[group.id] ?? ""}`,
        abbr: ability ? ability.toUpperCase() : "", selected: isPicked(group.id, key) };
      tab.options.push(opt);
    }
  }
  // Monk's lists the death save (group "misc") first; it goes after the six saves instead.
  const saves = tabs.get("save");
  if (saves) saves.options.sort((a, b) => (a.type === "misc") - (b.type === "misc"));

  const ordered = [...TAB_ORDER.filter((id) => tabs.has(id)).map((id) => tabs.get(id)),
    ...[...tabs.values()].filter((t) => !TAB_ORDER.includes(t.id))];
  const first = picked[0];
  const activeId = app._kgTab && tabs.has(app._kgTab) ? app._kgTab
    : first ? (first.type === "misc" ? "save" : first.type) : (tabs.has("skill") ? "skill" : ordered[0]?.id);
  for (const t of ordered) t.active = t.id === activeId;

  const modes = [["roll", "MonksTokenBar.PublicRoll"], ["gmroll", "MonksTokenBar.PrivateGMRoll"],
    ["blindroll", "MonksTokenBar.BlindGMRoll"], ["selfroll", "MonksTokenBar.SelfRoll"]]
    .map(([value, label]) => ({ value, label: game.i18n.localize(label), selected: app.rollmode === value }));

  for (const e of context.entries ?? []) e.kgVideo = /\.(webm|mp4|m4v|ogv)$/i.test(e.img ?? "");
  const n = context.entries?.length ?? 0;

  return {
    kgTabs: ordered,
    kgModes: modes,
    kgHasDice: tabs.has("dice"),
    kgActorCount: `${n} ${n === 1 ? "character" : "characters"}`,
    kgMoreOpen: !!(app.flavor || app.hidenpcname),
    kgRequestLabel: requestLabel(app, ordered)
  };
}

function requestLabel(app, tabs) {
  const names = [];
  for (const r of requests(app)) {
    if (r?.type === "dice") { names.push(`${r.count || 1}d${String(r.key).split("d")[1]}`); continue; }
    const opt = tabs.flatMap((t) => t.options).find((o) => o.type === r?.type && o.key === r?.key);
    if (opt) names.push(opt.full);
  }
  if (!names.length) return "Pick a roll";
  const dc = Number(app.dc);
  return `Request ${names.join(", ")}${Number.isFinite(dc) && String(app.dc ?? "").trim() !== "" ? ` · DC ${dc}` : ""}`;
}

function activate(app, el) {
  const root = el?.querySelector?.(".kg-rr");
  if (!root) return;

  // Add someone: a token on this scene when they have one, otherwise the actor (Monk's rolls for both).
  // Not Monk's addToken: its duplicate check reads entry.token.actor.id and throws once the list holds an
  // actor with no token.
  root.querySelector(".kg-rr-picker")?.replaceWith(createActorPicker({
    groups: actorChoices({ allowActors: true }),
    placeholder: "Add a character…",
    label: "Add a character",
    onPick: (item) => {
      const value = item.value instanceof Actor ? (item.value.getActiveTokens(true)[0] ?? item.value) : item.value;
      const actorId = (value.actor ?? value).id;
      if (app.entries.some((e) => (e.token?.actor ?? e.token)?.id === actorId)) return;
      app.entries = app.entries.concat(MonksTokenBar.getTokenEntries([value]));
      app.render(true);
    }
  }));

  const refreshLabel = () => {
    const names = [...root.querySelectorAll(".request-roll .request-option.selected")].map((o) =>
      o.dataset.type === "dice" ? o.textContent.trim() : o.dataset.label);
    const raw = root.querySelector("#monks-tokenbar-savingdc")?.value ?? "";
    const label = names.length ? `Request ${names.join(", ")}${raw.trim() !== "" ? ` · DC ${raw.trim()}` : ""}` : "Pick a roll";
    const span = root.querySelector(".kg-rr-label");
    if (span) span.textContent = label;
    root.querySelector(".kg-rr-request")?.setAttribute("data-tooltip", label);
  };
  refreshLabel();

  // Tabs only show and hide panels; a pick stays selected when you switch tabs.
  root.querySelectorAll("[data-kg-tab]").forEach((btn) => btn.addEventListener("click", () => {
    app._kgTab = btn.dataset.kgTab;
    root.querySelectorAll("[data-kg-tab]").forEach((b) => {
      const on = b === btn;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    root.querySelectorAll("[data-kg-panel]").forEach((p) => { p.hidden = p.dataset.kgPanel !== btn.dataset.kgTab; });
  }));

  // Monk's reads the DC on blur; the stepper and typing keep it current too.
  const dc = root.querySelector("#monks-tokenbar-savingdc");
  dc?.addEventListener("input", () => { app.dc = dc.value; refreshLabel(); });
  root.querySelectorAll("[data-kg-dc]").forEach((btn) => btn.addEventListener("click", () => {
    const step = Number(btn.dataset.kgDc);
    const current = Number(dc.value);
    const next = Math.max(0, (Number.isFinite(current) && dc.value !== "" ? current : DEFAULT_DC) + step);
    dc.value = String(next);
    app.dc = String(next);
    refreshLabel();
  }));

  // Monk's selectOption runs from the window's own click handler, after this one; read its result next tick.
  root.querySelector(".request-roll")?.addEventListener("click", () => setTimeout(refreshLabel, 0));
  root.querySelector(".request-roll")?.addEventListener("contextmenu", () => setTimeout(refreshLabel, 0));
}
