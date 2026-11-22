// Monk's TokenBar Contested Roll: pick each side from a searchable list.
//
// Each side gets the actor picker: player characters first, then other tokens on this scene, then every
// other actor. A token on this scene is used when the actor has one. An actor with no token here gets a
// stand-in (actorStandIn below): Monk's contested request reads token.document.hidden directly, which a
// bare actor lacks, while the rest of its code (the card's uuid, the roll, the owners for blind rolls)
// already works from an actor, as Request Roll does.
// Opened from the token bar's Contested Roll button: one or two selected tokens fill the sides in order,
// otherwise both start empty (Monk's own guess also pulls in targets). Opened by a macro, the API or a
// tile, the sides it was given stay. Gated by the same setting as the Request Roll layout (request-roll.mjs).
// Checked against Monk's TokenBar 13.02.

import { actorChoices, createActorPicker } from "./actor-picker.mjs";

const MODULE_ID = "kg-qol";
let openedFromBar = 0;

Hooks.once("setup", async () => {
  if (!game.modules.get("monks-tokenbar")?.active || !game.settings.get(MODULE_ID, "requestRollRedesign")) return;
  let ContestedRollApp;
  try {
    ({ ContestedRollApp } = await import(foundry.utils.getRoute("modules/monks-tokenbar/apps/contestedroll.js")));
  } catch (err) {
    console.warn(`${MODULE_ID} | Could not load Monk's TokenBar Contested Roll app; leaving its window as it is.`, err);
    return;
  }
  if (typeof ContestedRollApp?.prototype?._prepareBodyContext !== "function") {
    console.warn(`${MODULE_ID} | Monk's TokenBar Contested Roll app has changed; leaving its window as it is.`);
    return;
  }

  // The token bar's button (id="contested-roll") creates the window with no sides; note the click,
  // capture phase, before Monk's handler builds it.
  document.addEventListener("click", (event) => {
    if (event.target?.closest?.("button#contested-roll")) openedFromBar = Date.now();
  }, true);

  // No "Request with Roll" (it would roll everyone, players included, without a dialog).
  const prepareButtons = ContestedRollApp.prototype.prepareButtons;
  ContestedRollApp.prototype.prepareButtons = function (...args) {
    return (prepareButtons.apply(this, args) ?? []).filter((b) => b.action !== "requestRollPlusRoll");
  };

  const prepareBody = ContestedRollApp.prototype._prepareBodyContext;
  ContestedRollApp.prototype._prepareBodyContext = function (context, options) {
    if (!this._kgStarted) {
      this._kgStarted = true;
      if (openedFromBar && Date.now() - openedFromBar < 2000) {
        // One or two selected tokens fill the sides in order; anything else starts empty.
        const selected = (canvas?.tokens?.controlled ?? []).filter((t) => t.actor && t.actor.type !== "group");
        const fill = selected.length >= 1 && selected.length <= 2 ? selected : [];
        (this.entries ?? []).forEach((entry, i) => { entry.token = fill[i] ?? null; });
      }
      openedFromBar = 0;
    }
    return prepareBody.call(this, context, options);
  };

  Hooks.on("renderContestedRollApp", (app, element) => activate(app, element instanceof HTMLElement ? element : element?.[0]));
});

/** The token-shaped fields Monk's contested request reads, all pointing at the actor. */
function actorStandIn(actor) {
  const src = actor.prototypeToken?.texture?.src;
  const img = src && !src.includes("*") ? src : actor.img;
  return {
    id: actor.id,
    name: actor.prototypeToken?.name || actor.name,
    uuid: actor.uuid,
    actor,
    kgActorStandIn: true,
    document: { uuid: actor.uuid, hidden: false, texture: { src: img }, actor }
  };
}

function activate(app, el) {
  if (!el) return;
  el.classList.add("kg-contested");
  const groups = actorChoices({ allowActors: true });
  for (const li of el.querySelectorAll(".actor-list li.item[data-index]")) {
    const idx = Number(li.dataset.index);
    const entry = app.entries?.[idx];
    const name = li.querySelector(".name");
    if (!entry || !name) continue;
    const token = entry.token ?? null;
    if (!token) name.querySelector(".player-image")?.remove();
    const picker = createActorPicker({
      groups,
      value: token?.name ?? "",
      placeholder: idx === 0 ? "Choose who rolls…" : "Choose who they're against…",
      label: idx === 0 ? "Roller" : "Opponent",
      onPick: (item) => {
        const value = item.value;
        entry.token = value instanceof Actor ? (value.getActiveTokens(true)[0] ?? actorStandIn(value)) : value;
        app.render(true);
      }
    });
    name.querySelector("span")?.replaceWith(picker);
  }
}
