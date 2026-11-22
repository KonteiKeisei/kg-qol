// Flash Token Bar 5e (flash-rolls-5e): movement buttons on its bar, and its click swap. From Keisei
// Companion 1.2 (1.11.0).
//
// Movement: the GM's bar gets three buttons, Free movement, No movement and Combat turn.
//  - With Monk's TokenBar active, they set Monk's own movement (its "movement" setting, through its
//    changeGlobalMovement), so there is one movement rule, Monk's, whichever bar you use. Monk's then
//    does the stopping, the switch to combat movement when combat starts, and its notices.
//  - Without Monk's, KG QoL keeps the rule itself: a player can't drag a token while movement is off,
//    or outside that token's combat turn (the GM always can). It switches to Combat turn when combat
//    starts and back to the setting "Movement after combat" when the last combat ends.
// Clicks: a click on a portrait on Flash's bar also pans to that token; right-click selects without
// panning. With "One pick at a time", a plain click picks only that portrait (shift-click adds).
// Checked against Flash Token Bar 5e 1.30.9 and Monk's TokenBar 13.02.

const MODULE_ID = "kg-qol";
const FLASH = "flash-rolls-5e";
const MTB = "monks-tokenbar";
const BAR = "#flash-rolls-menu, .flash-rolls-menu, #flash5e-sidebar";
const MOVES = [
  { id: "free", icon: "fa-person-running", label: "Free movement" },
  { id: "none", icon: "fa-street-view", label: "No movement" },
  { id: "combat", icon: "fa-swords", label: "Combat turn only" },
];

const flashOn = () => !!game.modules.get(FLASH)?.active;
const monksOn = () => !!game.modules.get(MTB)?.active;
const own = (key) => game.settings.get(MODULE_ID, key);
let monks = null; // Monk's TokenBar class, imported when it is active

/** The movement rule now: Monk's when it is active, else KG QoL's own. */
const currentMovement = () => {
  try { return monksOn() ? game.settings.get(MTB, "movement") || "free" : own("flashMovement") || "free"; } catch { return "free"; }
};

async function setMovement(movement) {
  if (!game.user.isGM) return;
  if (monksOn() && monks?.changeGlobalMovement) return monks.changeGlobalMovement(movement);
  if (movement === "combat" && !game.combat?.started) return ui.notifications.warn("KG QoL: combat has not started.");
  await game.settings.set(MODULE_ID, "flashMovement", movement);
  ui.notifications.info(`KG QoL: ${MOVES.find((m) => m.id === movement)?.label ?? movement} for the players' tokens.`);
}

/* ---- KG QoL's own rule, only without Monk's TokenBar -------------------------------------------- */

function allowMovement(token) {
  if (monksOn() || game.user.isGM || !token) return true;
  const movement = own("flashMovement") || "free";
  if (movement === "free") return true;
  if (movement === "none") return false;
  const combat = game.combats?.active;
  if (!combat?.started) return false;
  return combat.combatant?.tokenId === token.id;
}

function warnBlocked(token) {
  if (token._kgqMoveWarned) return;
  token._kgqMoveWarned = true;
  setTimeout(() => delete token._kgqMoveWarned, 2000);
  ui.notifications.warn(own("flashMovement") === "combat" ? "KG QoL: you can only move on your turn." : "KG QoL: movement is off for now.");
}

/* ---- the buttons on Flash's bar ----------------------------------------------------------------- */

function buttons() {
  const box = document.createElement("div");
  box.className = "kgq-flash-moves";
  const now = currentMovement();
  for (const m of MOVES) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.move = m.id;
    b.dataset.tooltip = `${m.label}${monksOn() ? " (Monk's TokenBar movement)" : ""}`;
    b.setAttribute("aria-label", m.label);
    b.className = now === m.id ? "active" : "";
    b.innerHTML = `<i class="fa-solid ${m.icon}"></i>`;
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); setMovement(m.id); });
    box.append(b);
  }
  return box;
}

function inject() {
  if (!game.user.isGM || !own("flashMovementButtons")) return;
  const bar = document.querySelector(BAR);
  if (!bar) return;
  const old = bar.querySelector(":scope > .kgq-flash-moves");
  if (old) { for (const b of old.querySelectorAll("button")) b.classList.toggle("active", b.dataset.move === currentMovement()); return; }
  bar.classList.add("kgq-flash-moves-host");
  if (getComputedStyle(bar).position === "static") bar.style.position = "relative";
  bar.append(buttons());
}

/* ---- clicks on Flash's portraits ---------------------------------------------------------------- */

const portraitOf = (event) => {
  const img = event.target.closest?.(".actor.drag-wrapper .actor-img");
  return img?.closest(BAR) ? img : null;
};
function tokenOf(img) {
  const row = img.closest(".actor.drag-wrapper");
  if (!row) return null;
  if (row.dataset.tokenId) return canvas.tokens?.get(row.dataset.tokenId) ?? null;
  return row.dataset.actorId ? canvas.tokens?.placeables.find((t) => t.actor?.id === row.dataset.actorId) ?? null : null;
}

function onClick(event) {
  if (event._kgqSelectOnly) return;
  const img = portraitOf(event), row = img?.closest(".actor.drag-wrapper");
  if (!row) return;
  if (own("flashOnePick") && !event.shiftKey) {
    const was = row.classList.contains("selected");
    for (const other of row.closest(BAR).querySelectorAll(".actor.drag-wrapper.selected")) {
      if (other === row) continue;
      const off = new MouseEvent("click", { bubbles: true, cancelable: true, view: window });
      off._kgqSelectOnly = true;
      other.dispatchEvent(off);
    }
    if (was) { event.preventDefault(); event.stopImmediatePropagation(); }
  }
  if (!own("flashClickPans") || event._kgqNoPan) return;
  const token = tokenOf(img);
  if (token) canvas.animatePan({ x: token.center.x, y: token.center.y, duration: 250 });
}

function onContextMenu(event) {
  if (!own("flashClickPans")) return;
  const img = portraitOf(event), row = img?.closest(".actor.drag-wrapper");
  if (!row) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const pick = new MouseEvent("click", { bubbles: true, cancelable: true, view: window, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, altKey: event.altKey, metaKey: event.metaKey });
  pick._kgqNoPan = true;
  row.dispatchEvent(pick);
}

/* ---- setup -------------------------------------------------------------------------------------- */

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "flashMovementButtons", {
    name: "Flash Token Bar: movement buttons",
    hint: "Free movement, No movement and Combat turn buttons on Flash Token Bar 5e's bar (GM). With Monk's TokenBar active they set Monk's movement; without it, KG QoL stops players' tokens itself.",
    scope: "world", config: true, type: Boolean, default: true, requiresReload: true
  });
  game.settings.register(MODULE_ID, "flashMovement", { scope: "world", config: false, type: String, default: "free", onChange: () => inject() });
  game.settings.register(MODULE_ID, "flashMovementAfterCombat", {
    name: "Flash Token Bar: movement after combat",
    hint: "Without Monk's TokenBar: the movement rule once the last combat ends.",
    scope: "world", config: true, type: String, default: "free",
    choices: { free: "Free movement", none: "No movement", ignore: "Leave it as it is" }
  });
  game.settings.register(MODULE_ID, "flashClickPans", {
    name: "Flash Token Bar: click pans to the token",
    hint: "A click on a portrait on Flash Token Bar 5e's bar also pans the map to that token; right-click picks it without panning.",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, "flashOnePick", {
    name: "Flash Token Bar: one pick at a time",
    hint: "A plain click on a portrait picks only that one (shift-click adds), instead of adding to the picks.",
    scope: "client", config: true, type: Boolean, default: true
  });

  // KG QoL's own movement rule (without Monk's TokenBar): players can't drag a token it forbids.
  if (!game.modules.get(FLASH)?.active || game.modules.get(MTB)?.active) return;
  const target = "foundry.canvas.placeables.Token.prototype._canDrag";
  const wrap = function (wrapped, ...args) {
    const ok = wrapped(...args);
    if (!ok || allowMovement(this.document)) return ok;
    warnBlocked(this.document);
    return false;
  };
  if (globalThis.libWrapper) libWrapper.register(MODULE_ID, target, wrap, "WRAPPER");
  else {
    const proto = foundry.canvas.placeables.Token.prototype, original = proto._canDrag;
    proto._canDrag = function (...args) { return wrap.call(this, (...a) => original.apply(this, a), ...args); };
  }
});

Hooks.once("ready", async () => {
  if (!flashOn()) return;
  if (monksOn()) {
    try { ({ MonksTokenBar: monks } = await import(foundry.utils.getRoute("modules/monks-tokenbar/monks-tokenbar.js"))); }
    catch (err) { console.warn(`${MODULE_ID} | Could not load Monk's TokenBar; the Flash movement buttons can't set its movement.`, err); }
  }
  document.addEventListener("click", onClick, true);
  document.addEventListener("contextmenu", onContextMenu, true);
  if (!game.user.isGM || !own("flashMovementButtons")) return;
  Hooks.on("flash-rolls-5e.ready", inject);
  Hooks.on("renderApplicationV2", (app) => { if (app?.id === "flash-rolls-menu") inject(); });
  // Monk's movement saved for the first time is a created setting, after that an updated one.
  for (const hook of ["createSetting", "updateSetting"]) Hooks.on(hook, (s) => { if (s.key === `${MTB}.movement`) inject(); });
  setTimeout(inject, 1000);
});

// Without Monk's: drags slipping past _canDrag (keyboard moves, other modules) are stopped too.
Hooks.on("preUpdateToken", (doc, change) => {
  if (!flashOn() || monksOn() || game.user.isGM || !("x" in change || "y" in change)) return;
  if (allowMovement(doc)) return;
  warnBlocked(doc);
  return false;
});
Hooks.on("updateCombat", (combat, delta) => {
  if (!flashOn() || monksOn() || !game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  if (delta.round === 1 && combat.turn === 0 && combat.started) setMovement("combat");
});
Hooks.on("deleteCombat", (combat) => {
  if (!flashOn() || monksOn() || !game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  const after = own("flashMovementAfterCombat");
  if (combat.started && !game.combats.size && after !== "ignore") setMovement(after);
});
