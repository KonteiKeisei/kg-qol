import { leaderResult, bestModifier, leaderRequests, rowTotal } from "./group-leader.mjs";

const MODULE_ID = "kg-qol";

// 3DS:ATLAS's Changelogger shows release_notes.txt after an update, for modules registered with it.
Hooks.once("setup", () => {
  try {
    game.modules.get("3ds-atlas")?.api?.register?.(MODULE_ID, { title: "KG QoL", github: "KonteiKeisei/kg-qol" });
  } catch (err) {
    console.warn(`${MODULE_ID} | Changelogger`, err);
  }
});

// Token effect icons are sized from the grid, not the token. On a 0.1 x 0.1
// token each icon ends up wider than the token itself. After everything else has
// laid the icons out (core Foundry, or Custom D&D 5e's radial ring), shrink them
// so no icon is wider than a set share of the token.
//
// This runs from the refreshToken hook rather than wrapping _refreshEffects, so it
// always runs last no matter what order other modules' wrappers land in.

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "effectIconMaxPercent", {
    name: "Max effect icon size (% of token)",
    hint: "Token effect icons are shrunk so they are never wider than this share of the token. Icons that already fit are left alone.",
    scope: "world",
    config: true,
    type: Number,
    range: { min: 5, max: 100, step: 5 },
    default: 20,
    onChange: () => {
      for (const token of canvas?.tokens?.placeables ?? []) token.renderFlags.set({ refreshEffects: true });
    }
  });
});

// The chat card styling and sidebar options that were here (1.5.0 to 1.6.3) moved to the KG UI module.

// Group checks on Monk's TokenBar request cards: leader with help (rules in group-leader.mjs).
//
// Applies to every request card with a DC and two or more rollers. The roller with the best
// modifier leads; each helper's success adds 1 and each failure takes 1 away. The result is worked
// out from the card each time it is drawn, so rerolls and Tenacity bumps are counted. The GM can
// pick another leader on the card; that choice is kept on the message (flags.kg-qol.leader).
// The GM's client works out each roller's modifier and keeps it on the message (flags.kg-qol.mods),
// so a player who cannot see another character's sheet still gets the same leader and result.
// Players see the result once the rolls are public or revealed, the DC only if Monk's shows it,
// and names only where Monk's shows them.
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);

Hooks.on("renderChatMessageHTML", (message, html) => {
  const card = message.flags?.["monks-tokenbar"];
  if (card?.what !== "savingthrow" || !game.modules.get("monks-tokenbar")?.active) return;
  const requests = leaderRequests(card.requests);
  if (!requests.length) return;
  const entries = Object.entries(card).filter(([k, v]) => k.startsWith("token") && v?.id).map(([, v]) => v);
  if (entries.length < 2 || !(Number(card.dc) > 0)) return;
  const gm = game.user.isGM;
  let mods = message.getFlag(MODULE_ID, "mods") ?? null;
  if (gm) {
    const worked = Object.fromEntries(entries.map((e) => [e.id, bestModifier(game.actors.get(e.actorid), requests)]));
    if (game.users.activeGM?.id === game.user.id && JSON.stringify(worked) !== JSON.stringify(mods ?? {}))
      void message.setFlag(MODULE_ID, "mods", worked);
    mods = worked;
  }
  if (!mods) return; // a player before the GM has seen the card
  const rows = entries.map((e) => ({
    id: e.id, name: gm || e.showname !== false ? (e.name ?? "?") : "Someone",
    modifier: mods[e.id] ?? null, total: rowTotal(e), revealed: e.reveal === true }));
  const result = leaderResult(rows, card.dc, message.getFlag(MODULE_ID, "leader") ?? null);
  if (!result) return;

  const visible = gm || card.rollmode === "roll" || rows.every((r) => r.total === null || r.revealed);
  const dcText = gm || card.showdc ? ` vs DC ${result.dc}` : "";
  const { leader } = result;
  let line;
  if (!visible) line = "Results hidden until revealed.";
  else if (leader.total === null) line = `Waiting on ${esc(leader.name)}${result.waiting > 1 ? ` and ${result.waiting - 1} more` : ""}.`;
  else {
    const sum = `${leader.total} + ${result.help} - ${result.hurt} = ${result.total}${dcText}`;
    line = result.done
      ? `${sum}: <b>${result.success ? "Succeeds" : "Fails"}</b>`
      : `${sum} so far. Waiting on ${result.waiting} roll${result.waiting === 1 ? "" : "s"}.`;
  }
  const mod = leader.modifier === null ? "" : ` (${signed(leader.modifier)})`;
  const pick = gm
    ? `<select class="kg-qol-leader" aria-label="Leader">${rows.map((r) =>
        `<option value="${esc(r.id)}"${r.id === leader.id ? " selected" : ""}>${esc(r.name)}${
          r.modifier === null ? "" : ` (${signed(r.modifier)})`}</option>`).join("")}</select>`
    : `<b>${esc(leader.name)}</b>${mod}`;
  const box = document.createElement("div");
  box.className = "kg-qol-group-check";
  box.style.cssText = "margin:6px 0 2px;padding:5px 7px;border:1px solid var(--color-border-light-tertiary,#7a7971);border-radius:4px;";
  box.innerHTML = `<div style="font-weight:600;margin-bottom:2px;">Group check: leader with help</div>
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">Leader: ${pick}${result.picked && !gm ? " (GM's pick)" : ""}</div>
    <div>${line}</div>`;
  const anchor = html.querySelector(".message-content") ?? html.querySelector(".monks-tokenbar.savingthrow") ?? html;
  anchor.appendChild(box);
  box.querySelector("select.kg-qol-leader")?.addEventListener("change", (event) => {
    const id = event.currentTarget.value;
    const best = leaderResult(rows.map((r) => ({ ...r })), card.dc, null)?.leader?.id;
    // Choosing the best-modifier roller clears the pick, so the card follows the rule again.
    if (id === best) void message.unsetFlag(MODULE_ID, "leader");
    else void message.setFlag(MODULE_ID, "leader", id);
  });
});

// Tenacity's rest reset never runs for a rest a player completes.
//
// Tenacity (1.2.4, the last release for Foundry 13) clears Motes from dnd5e.restCompleted, but only
// on the GM's client. That hook fires only on the client that ran the rest, and a rest from a dnd5e
// request card (Rest Recovery's promptRest, a KG Realms camp) or a player's own sheet runs on the
// player's client, so the reset is skipped.
//
// Patch: when a rest completes on a player's client, the active GM runs Tenacity's own handler for
// it, so its Reset On setting, Inspiration conversion and chat line all apply as normal. A rest the
// GM runs is left to Tenacity, as before.
// On moving to Foundry 14: check the latest Tenacity release; drop this if fixed.
const SOCKET = `module.${MODULE_ID}`;

Hooks.on("dnd5e.restCompleted", (actor, result, config) => {
  if (game.user.isGM || !game.modules.get("tenacity")?.active || !actor?.uuid) return;
  const type = config?.type ?? result?.type;
  if (type !== "long" && type !== "short") return;
  game.socket.emit(SOCKET, { action: "tenacityRest", actorUuid: actor.uuid, type, messageId: result?.message?.id ?? null });
});

Hooks.once("ready", () => {
  game.socket.on(SOCKET, async (data) => {
    if (data?.action !== "tenacityRest" || game.users.activeGM !== game.user) return;
    const handler = Object.values(Hooks.events?.["dnd5e.restCompleted"] ?? {})
      .map((h) => h?.fn).find((fn) => fn?.name === "_onRestCompleted");
    if (!handler) return console.warn(`${MODULE_ID} | Tenacity's rest handler was not found; Motes not reset after a player's rest.`);
    const actor = fromUuidSync(data.actorUuid);
    if (!actor) return;
    try {
      await handler(actor, { message: game.messages.get(data.messageId) ?? null }, { type: data.type });
    } catch (err) {
      console.error(`${MODULE_ID} | Tenacity rest reset failed`, err);
    }
  });
});

Hooks.on("refreshToken", (token, flags) => {
  if (flags.refreshEffects) clampEffectIcons(token);
});

function clampEffectIcons(token) {
  const effects = token.effects;
  if (!effects?.bg) return;
  // The overlay effect (e.g. Dead) is meant to cover the whole token.
  const icons = effects.children.filter(c => c !== effects.bg && c !== effects.overlay && c instanceof PIXI.Sprite);
  if (!icons.length) return;

  const percent = game.settings.get(MODULE_ID, "effectIconMaxPercent");
  const maxSize = Math.min(token.w, token.h) * (percent / 100);

  if (icons.some(i => i.customDnd5eBgParams)) layoutRadial(token, effects, icons, maxSize);
  else clampGrid(token, effects, icons, maxSize);
}

// Radius of the token's visible ring, in the token's local pixels. A dynamic ring
// is drawn inside the token's square and grows or shrinks with the art's scale.
function ringRadius(token) {
  const radius = Math.min(token.w, token.h) / 2;
  if (!token.document.ring?.enabled) return radius;
  const { scaleX = 1, scaleY = 1 } = token.document.texture ?? {};
  return radius * Math.min(Math.abs(scaleX), Math.abs(scaleY));
}

// Custom D&D 5e radial status effects. Its ring of icons sits a fixed distance out
// from the token, which on small tokens floats well clear of the token's ring. Keep
// each icon's angle but pull it in so its center sits on the ring line, and shrink
// it if it is too big. Its own size bookkeeping is updated too, so the hover zoom
// and backing circles redraw to match.
function layoutRadial(token, effects, icons, maxSize) {
  const slotSize = Math.max(...icons.map(i => i.customDnd5eBgParams?.slotSize ?? 0));
  const f = slotSize > maxSize ? maxSize / slotSize : 1;
  const cx = token.w / 2;
  const cy = token.h / 2;
  const radius = ringRadius(token);

  for (const icon of icons) {
    const params = icon.customDnd5eBgParams;
    if (!params) continue;
    if (f < 1) {
      icon.scale.set(icon.scale.x * f, icon.scale.y * f);
      if (icon.customDnd5eBaseScale) icon.customDnd5eBaseScale *= f;
      // gridScale is only used for the gold ring's line width, so it thins with the icon.
      icon.customDnd5eBgParams = { gridScale: params.gridScale * f, slotSize: params.slotSize * f };
    }
    const angle = Math.atan2(icon.y - cy, icon.x - cx);
    icon.position.set(cx + (radius * Math.cos(angle)), cy + (radius * Math.sin(angle)));
  }

  // Same drawing as Custom D&D 5e's backing circles, at the new size.
  const bg = effects.bg.clear();
  for (const icon of icons) {
    const params = icon.customDnd5eBgParams;
    if (!params) continue;
    const ratio = icon.customDnd5eBaseScale ? icon.scale.x / icon.customDnd5eBaseScale : 1;
    const radius = (params.slotSize * 0.6) * ratio;
    bg.beginFill(0x242731);
    bg.drawCircle(icon.x, icon.y, radius);
    bg.endFill();
    bg.lineStyle(params.gridScale, 0x9f9275, 1, 1);
    bg.drawCircle(icon.x, icon.y, radius);
    bg.lineStyle(0);
  }
}

// Core Foundry layout: square icons in columns down the token's left edge.
function clampGrid(token, effects, icons, maxSize) {
  const current = Math.max(...icons.map(i => Math.max(i.width, i.height)));
  if (!(current > maxSize)) return;

  const size = maxSize;
  const rows = Math.max(1, Math.floor(token.h / size));
  const bg = effects.bg.clear().beginFill(0x000000, 0.40).lineStyle(Math.min(1, size / 10), 0x000000);
  icons.forEach((icon, i) => {
    icon.width = icon.height = size;
    icon.x = Math.floor(i / rows) * size;
    icon.y = (i % rows) * size;
    const inset = Math.min(1, size / 10);
    bg.drawRoundedRect(icon.x + inset, icon.y + inset, size - (2 * inset), size - (2 * inset), Math.min(2, size / 5));
  });
  bg.endFill();
}
