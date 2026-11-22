// Searchable actor dropdown used by the Monk's TokenBar windows (Request Roll, Contested Roll).
//
// Starts empty. Typing filters by name. Player characters (characters a player owns) come first,
// then the other tokens on this scene, then (when actors without a token are allowed) every other
// actor this user can see. Keyboard: arrows move, Enter picks, Escape closes.

let pickerCount = 0;

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const byName = (a, b) => a.name.localeCompare(b.name, game.i18n.lang);
const isPlayerCharacter = (actor) => actor?.type === "character" && actor.hasPlayerOwner;

/**
 * The choices, grouped. Each item: { key, name, img, group, value } where value is a Token
 * placeable or (allowActors) an Actor.
 */
export function actorChoices({ allowActors = true } = {}) {
  const gm = game.user.isGM;
  const tokens = (canvas?.tokens?.placeables ?? [])
    .filter((t) => t.actor && (gm || !t.document.hidden) && (gm || t.visible !== false));
  const pcs = [], scene = [], others = [];
  const seenActors = new Set();

  for (const t of tokens) {
    const item = { key: `t:${t.id}`, name: t.name || t.actor.name, img: t.document.texture?.src || t.actor.img, value: t };
    if (isPlayerCharacter(t.actor)) {
      if (seenActors.has(t.actor.id)) continue; // a linked PC with two tokens shows once
      seenActors.add(t.actor.id);
      pcs.push(item);
    } else scene.push(item);
  }
  if (allowActors) {
    for (const actor of game.actors ?? []) {
      if (seenActors.has(actor.id) || !actor.visible) continue;
      const item = { key: `a:${actor.id}`, name: actor.name, img: actor.img, value: actor };
      if (isPlayerCharacter(actor)) { seenActors.add(actor.id); pcs.push(item); }
      // An actor with any token on this scene (linked, or an unlinked copy) is already listed as that token.
      else if (!tokens.some((t) => t.document.actorId === actor.id)) others.push(item);
    }
  }
  const groups = [
    { label: "Player characters", items: pcs.sort(byName) },
    { label: "On this scene", items: scene.sort(byName) },
    { label: "Other actors", items: others.sort(byName) }
  ];
  return groups.filter((g) => g.items.length);
}

/**
 * A combobox element. `onPick(item)` gets the chosen item. `value` is the name shown when something is
 * already chosen (empty otherwise).
 */
export function createActorPicker({ groups, onPick, placeholder = "Choose a character…", label = "Character", value = "" }) {
  const id = `kg-picker-${++pickerCount}`;
  const wrap = document.createElement("div");
  wrap.className = "kg-picker";
  wrap.innerHTML = `
    <i class="fa-solid fa-magnifying-glass kg-picker-icon" inert></i>
    <input type="text" class="kg-picker-input" role="combobox" aria-autocomplete="list" aria-expanded="false"
      aria-controls="${id}-list" aria-label="${esc(label)}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false" value="${esc(value)}">
    <i class="fa-solid fa-chevron-down kg-picker-caret" inert></i>`;
  const input = wrap.querySelector("input");
  // The list lives on <body> while open, so a window's overflow or scale can't clip or shift it.
  const list = document.createElement("ul");
  list.className = "kg-picker-list";
  list.id = `${id}-list`;
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", label);
  list.hidden = true;
  const all = groups.flatMap((g) => g.items);
  let shown = [];
  let active = -1;

  const place = () => {
    const r = input.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    list.style.left = `${r.left}px`;
    list.style.width = `${Math.max(r.width, 220)}px`;
    if (below < 220 && r.top > below) { list.style.top = ""; list.style.bottom = `${window.innerHeight - r.top + 4}px`; }
    else { list.style.bottom = ""; list.style.top = `${r.bottom + 4}px`; }
  };

  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const filter = q && q !== value.toLowerCase();
    shown = [];
    let html = "";
    for (const g of groups) {
      const items = filter ? g.items.filter((i) => i.name.toLowerCase().includes(q)) : g.items;
      if (!items.length) continue;
      html += `<li class="kg-picker-group" role="presentation">${esc(g.label)}</li>`;
      for (const item of items) {
        const n = shown.push(item) - 1;
        html += `<li class="kg-picker-option" role="option" id="${id}-o${n}" data-n="${n}" aria-selected="false">
          <img src="${esc(item.img)}" alt="" loading="lazy"><span>${esc(item.name)}</span></li>`;
      }
    }
    list.innerHTML = html || `<li class="kg-picker-none" role="presentation">No matches</li>`;
    setActive(shown.length ? 0 : -1);
  };

  const setActive = (n) => {
    active = n;
    list.querySelectorAll(".kg-picker-option").forEach((li) => {
      const on = Number(li.dataset.n) === n;
      li.classList.toggle("active", on);
      li.setAttribute("aria-selected", String(on));
      if (on) li.scrollIntoView({ block: "nearest" });
    });
    if (n >= 0) input.setAttribute("aria-activedescendant", `${id}-o${n}`);
    else input.removeAttribute("aria-activedescendant");
  };

  // The list sits on <body>, so it must go away if the window closes or redraws while it's open.
  const watch = () => {
    if (list.hidden) return;
    if (!wrap.isConnected) { close(); return; }
    requestAnimationFrame(watch);
  };
  const open = () => {
    if (!list.hidden) return;
    document.body.append(list);
    draw();
    place();
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    requestAnimationFrame(watch);
  };
  const close = () => {
    list.hidden = true;
    list.remove();
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };
  const pick = (n) => {
    const item = shown[n];
    if (!item) return;
    close();
    input.value = value ? item.name : "";
    onPick(item);
  };

  input.addEventListener("focus", () => { if (value) input.select(); open(); });
  input.addEventListener("click", open);
  input.addEventListener("input", () => { if (list.hidden) open(); else draw(); });
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") { event.preventDefault(); if (list.hidden) open(); else setActive(Math.min(shown.length - 1, active + 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(Math.max(0, active - 1)); }
    else if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); if (!list.hidden) pick(active); }
    else if (event.key === "Escape" && !list.hidden) { event.preventDefault(); event.stopPropagation(); close(); input.value = value; }
  });
  input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) { close(); input.value = value; } }, 120));
  // mousedown, so the input keeps focus and the pick lands before blur closes the list.
  list.addEventListener("mousedown", (event) => {
    event.preventDefault();
    const li = event.target.closest(".kg-picker-option");
    if (li) pick(Number(li.dataset.n));
  });
  list.addEventListener("mousemove", (event) => {
    const li = event.target.closest(".kg-picker-option");
    if (li && Number(li.dataset.n) !== active) setActive(Number(li.dataset.n));
  });
  wrap.kgItemCount = all.length;
  wrap.kgClose = close;
  return wrap;
}
