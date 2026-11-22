// Monk's TokenBar: the Request button rolls for you.
//
// When the GM sends a Request Roll or Contested Roll from its window (the Request button, not a macro,
// tile or the API), the card is followed up at once:
// - A player character whose owner is logged in: that player's client opens the normal roll dialog,
//   as if they had clicked their roll on the card. If several players own it, the one whose assigned
//   character it is gets it, otherwise the first.
// - Everyone else (NPCs, and characters whose players are logged out): the GM's client rolls them
//   straight away, without a dialog.
// - Self roll mode: the GM rolls everyone (Monk's doesn't let players roll a self-roll card).
// Anyone already rolled on the card is skipped. The rolls go through Monk's own roll code, so the
// card, DC, success marks and the leader-with-help result work as usual.
//
// One open roll per card row: every roll dialog opened from a Monk's card (by this prompt or by a click
// on the card) is tagged with its row on the client that shows it. Clicking a row's dice button, or the
// GM's Roll All / Roll NPCs, first closes the open dialogs for those rows on every client, then Monk's
// opens the new roll for whoever clicked, so a stale dialog can't overwrite the newer result.
// Checked against Monk's TokenBar 13.02.

const MODULE_ID = "kg-qol";
const SOCKET = `module.${MODULE_ID}`;
const KINDS = { savingthrow: "savingthrow", contestedroll: "contestedroll" };

const rollers = {}; // what -> Monk's SavingThrow / ContestedRoll
let pending = null; // { what, at } set by a click on a window's Request button

// Card row key: `${messageId}:${tokenId}`.
const open = new Map(); // key -> Set of dialogs showing that row's roll on this client
const expected = [];    // [{ key, at }] rolls about to open a dialog here, oldest first
const EXPECT_MS = 120000;
const rowKey = (messageId, tokenId) => `${messageId}:${tokenId}`;

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "monksAutoRoll", {
    name: "Monk's Request rolls for you",
    hint: "After the GM presses Request in Monk's Request Roll or Contested Roll window, logged-in players get their roll dialog right away, and NPCs and logged-out characters are rolled by the GM. Macros, tiles and the API are left alone.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
});

Hooks.once("setup", async () => {
  if (!game.modules.get("monks-tokenbar")?.active) return;
  try {
    ({ SavingThrow: rollers.savingthrow } = await import(foundry.utils.getRoute("modules/monks-tokenbar/apps/savingthrow.js")));
    ({ ContestedRoll: rollers.contestedroll } = await import(foundry.utils.getRoute("modules/monks-tokenbar/apps/contestedroll.js")));
  } catch (err) {
    console.warn(`${MODULE_ID} | Could not load Monk's TokenBar roll code; Request won't roll for you.`, err);
    return;
  }

  // Capture phase, so this runs before Monk's own click handler sends the request.
  document.addEventListener("click", (event) => {
    const button = event.target?.closest?.('[data-action="requestRoll"]');
    const app = button?.closest(".application");
    if (!app) return;
    const what = app.classList.contains("savingthrow") ? KINDS.savingthrow
      : app.classList.contains("contestedroll") ? KINDS.contestedroll : null;
    if (what) pending = { what, at: Date.now() };
  }, true);

  // A click on a Monk's card that rolls: one row's dice, or the GM's Roll All / Roll NPCs.
  document.addEventListener("click", (event) => {
    const control = event.target?.closest?.(".item-roll, .roll-all, .roll-npc");
    const messageId = control?.closest("[data-message-id]")?.dataset.messageId;
    const message = messageId && game.messages.get(messageId);
    const card = message?.flags?.["monks-tokenbar"];
    if (!card || !rollers[card.what]) return;
    let ids;
    if (control.classList.contains("item-roll")) {
      const id = control.closest(".item[data-item-id]")?.dataset.itemId;
      if (!id) return;
      ids = [id];
      expect(rowKey(messageId, id)); // the dialog Monk's opens next is this row's
    } else {
      const npcOnly = control.classList.contains("roll-npc");
      ids = Object.entries(card).filter(([k, v]) => k.startsWith("token") && v?.id && v.roll === undefined)
        .filter(([, v]) => !npcOnly || game.actors.get(v.actorid)?.type !== "character").map(([, v]) => v.id);
    }
    cancel(ids.map((id) => rowKey(messageId, id)));
  }, true);

  // Tag each roll dialog (and Monk's "pick a roll" chooser) with the row it belongs to.
  const tag = (app, consume) => {
    if (app._kgRowKey) return;
    while (expected.length && Date.now() - expected[0].at > EXPECT_MS) expected.shift();
    const next = expected[0];
    if (!next) return;
    if (consume) expected.shift();
    app._kgRowKey = next.key;
    if (!open.has(next.key)) open.set(next.key, new Set());
    open.get(next.key).add(app);
  };
  Hooks.on("renderRollConfigurationDialog", (app) => tag(app, true));
  Hooks.on("renderDialogV2", (app) => { if (app.options?.classes?.includes("savingthrow-picker")) tag(app, false); });
  const untag = (app) => { if (app._kgRowKey) open.get(app._kgRowKey)?.delete(app); };
  Hooks.on("closeRollConfigurationDialog", untag);
  Hooks.on("closeDialogV2", untag);

  Hooks.on("createChatMessage", (message, options, userId) => {
    if (userId !== game.user.id || !pending) return;
    const what = message.flags?.["monks-tokenbar"]?.what;
    if (what !== pending.what || Date.now() - pending.at > 10000) return;
    pending = null;
    if (!game.user.isGM || !game.settings.get(MODULE_ID, "monksAutoRoll")) return;
    // Let Monk's finish its own follow-up for this card first.
    setTimeout(() => void followUp(message, what), 250);
  });
});

Hooks.once("ready", () => {
  game.socket.on(SOCKET, (data) => {
    if (data?.action === "monksCancel") closeRows(data.keys ?? []);
    else if (data?.action === "monksRoll" && data.userId === game.user.id) void rollForMe(data);
  });
});

function expect(key) {
  expected.push({ key, at: Date.now() });
}

/** Close these rows' open roll dialogs here and on every other client. */
function cancel(keys) {
  if (!keys.length) return;
  closeRows(keys);
  game.socket.emit(SOCKET, { action: "monksCancel", keys });
}

/** Close this client's open roll dialogs for these rows. */
function closeRows(keys) {
  for (const key of keys) {
    for (let i = expected.length - 1; i >= 0; i--) {
      // A prompt still waiting to open its dialog here is dropped too, unless it's the click just made.
      if (expected[i].key === key && Date.now() - expected[i].at > 300) expected.splice(i, 1);
    }
    for (const app of open.get(key) ?? []) {
      app._kgCancelled = true;
      void app.close();
    }
    open.delete(key);
  }
}

/** The owner who should get the dialog for this actor, or null (the GM rolls it). */
function playerFor(actor) {
  if (actor?.type !== "character") return null;
  const owners = game.users.filter((u) => !u.isGM && u.active && actor.testUserPermission(u, "OWNER"));
  return owners.find((u) => u.character?.id === actor.id) ?? owners[0] ?? null;
}

async function followUp(message, what) {
  const roller = rollers[what];
  const card = message.flags?.["monks-tokenbar"];
  if (!roller || !card) return;
  const entries = Object.entries(card).filter(([k, v]) => k.startsWith("token") && v?.id).map(([, v]) => v);
  const gmIds = [];
  const byUser = new Map();
  for (const entry of entries) {
    if (entry.roll !== undefined) continue;
    const doc = fromUuidSync(entry.uuid);
    const actor = doc?.actor ?? doc ?? game.actors.get(entry.actorid);
    const player = card.rollmode === "selfroll" ? null : playerFor(actor);
    if (player) {
      if (!byUser.has(player.id)) byUser.set(player.id, []);
      byUser.get(player.id).push(entry.id);
    } else gmIds.push(entry.id);
  }
  for (const [userId, ids] of byUser) game.socket.emit(SOCKET, { action: "monksRoll", what, messageId: message.id, ids, userId });
  if (gmIds.length) {
    try {
      await roller.onRollAbility(gmIds, message, true, {});
    } catch (err) {
      console.error(`${MODULE_ID} | Rolling for NPCs and logged-out characters failed`, err);
    }
  }
}

async function rollForMe({ what, messageId, ids }) {
  const roller = rollers[what];
  if (!roller) return;
  // The socket message can beat the chat message here; wait for it briefly.
  let message = game.messages.get(messageId);
  for (let i = 0; !message && i < 20; i++) {
    await new Promise((r) => setTimeout(r, 150));
    message = game.messages.get(messageId);
  }
  if (!message) return;
  for (const id of ids) expect(rowKey(messageId, id));
  try {
    await roller.onRollAbility(ids, message, false, {});
  } catch (err) {
    console.error(`${MODULE_ID} | Opening your roll from the request failed`, err);
  }
}
