const registration = Symbol.for("kg-qol.tidy-spell-progression");
const sheets = new WeakMap();
let nextId = 0;
let closeOpenPanel;

if (!globalThis[registration]) {
  globalThis[registration] = true;
  Hooks.on("renderTidy5eCharacterSheetQuadrone", renderSheet);
  Hooks.on("closeTidy5eCharacterSheetQuadrone", closeSheet);
}

function renderSheet(app, html) {
  const root = html instanceof HTMLElement ? html : app.element;
  const actor = app.document ?? app.actor;
  if (game.system.id !== "dnd5e" || actor?.type !== "character" || !root?.querySelectorAll) return;
  const previous = sheets.get(app);
  if (previous?.root === root) {
    previous.refresh();
    return;
  }
  previous?.dispose();

  function refresh() {
    for (const row of root.querySelectorAll(".character-traits .list-entry[data-item-id]")) {
      const link = row.querySelector(".class-item a.trait-class");
      const item = actor.items.get(row.dataset.itemId);
      if (!link || item?.type !== "class") continue;

      const casting = item.spellcasting;
      const model = CONFIG.DND5E.spellcasting?.[casting?.type];
      const existing = link.nextElementSibling;
      const hasButton = existing?.classList.contains("kg-spell-book");
      if (!casting?.progression || casting.progression === "none" || !model?.slots ||
          typeof model.calculateSlots !== "function") {
        if (hasButton) existing.remove();
        continue;
      }
      if (!hasButton) addButton(app, link, item);
    }
  }

  const observer = new MutationObserver(refresh);
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-item-id"] });
  sheets.set(app, { root, refresh, dispose: () => observer.disconnect() });
  refresh();
}

function closeSheet(app) {
  sheets.get(app)?.dispose();
  sheets.delete(app);
}

function addButton(app, link, item) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "kg-spell-book color-text-gold-emphasis";
  button.setAttribute("aria-label", item.name + " spell slot progression");
  button.setAttribute("aria-expanded", "false");
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-magic";
  icon.setAttribute("aria-hidden", "true");
  const marker = link.querySelector(".icon-class-original");
  if (marker) icon.style.fontSize = getComputedStyle(marker).fontSize;
  button.append(icon);
  link.after(button);

  let panel;
  let pinned = false;
  let closeTimer;
  let listeners;

  function close() {
    clearTimeout(closeTimer);
    if (closeOpenPanel === close) closeOpenPanel = undefined;
    listeners?.abort();
    panel?.remove();
    panel = undefined;
    pinned = false;
    button.setAttribute("aria-expanded", "false");
    button.removeAttribute("aria-controls");
  }

  function position() {
    const anchor = button.getBoundingClientRect();
    if (!anchor.width || anchor.bottom < 0 || anchor.top > innerHeight) {
      close();
      return;
    }
    const width = panel.offsetWidth;
    const roomAbove = anchor.top - 14;
    const roomBelow = innerHeight - anchor.bottom - 14;
    const above = panel.scrollHeight > roomBelow && roomAbove > roomBelow;
    panel.style.maxHeight = Math.max(80, above ? roomAbove : roomBelow) + "px";
    panel.style.left = Math.max(8, Math.min(anchor.left, innerWidth - width - 8)) + "px";
    panel.style.top = Math.max(8, above ? anchor.top - panel.offsetHeight - 6 : anchor.bottom + 6) + "px";
  }

  function open() {
    clearTimeout(closeTimer);
    if (panel) return;
    const data = spellProgression(item, CONFIG.DND5E, CONFIG.Actor.documentClass);
    if (!data) return;
    closeOpenPanel?.();
    closeOpenPanel = close;
    panel = renderProgression(item, data);
    panel.id = "kg-spell-progression-" + ++nextId;
    panel.setAttribute("popover", "manual");
    button.after(panel);
    panel.showPopover();
    position();
    if (!panel) return;
    const currentRow = panel.querySelector(".kg-spell-current");
    if (currentRow) panel.scrollTop = Math.max(0, currentRow.offsetTop - panel.clientHeight / 2);
    button.setAttribute("aria-controls", panel.id);
    button.setAttribute("aria-expanded", "true");

    listeners = new AbortController();
    const options = { signal: listeners.signal };
    panel.addEventListener("pointerenter", () => clearTimeout(closeTimer), options);
    panel.addEventListener("pointerleave", scheduleClose, options);
    panel.addEventListener("focusout", scheduleClose, options);
    window.addEventListener("resize", position, options);
    window.addEventListener("scroll", event => {
      if (panel && (!(event.target instanceof Node) || !panel.contains(event.target))) position();
    }, { ...options, capture: true });
    document.addEventListener("pointerdown", event => {
      if (!button.contains(event.target) && !panel?.contains(event.target)) close();
    }, options);
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      const restoreFocus = panel?.contains(document.activeElement);
      event.preventDefault();
      event.stopPropagation();
      if (restoreFocus) button.focus();
      close();
    }, { ...options, capture: true });
    const root = button.closest(".application") ?? button.parentElement;
    const observer = new MutationObserver(() => {
      if (!button.isConnected || !button.getClientRects().length) close();
    });
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
    options.signal.addEventListener("abort", () => observer.disconnect(), { once: true });
    const hook = Hooks.on("closeTidy5eCharacterSheetQuadrone", closed => {
      if (closed === app) close();
    });
    options.signal.addEventListener("abort", () => Hooks.off("closeTidy5eCharacterSheetQuadrone", hook), { once: true });
  }

  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (!pinned && document.activeElement !== button && !panel?.contains(document.activeElement) &&
          !button.matches(":hover") && !panel?.matches(":hover")) close();
    }, 200);
  }

  button.addEventListener("pointerenter", open);
  button.addEventListener("pointerleave", scheduleClose);
  button.addEventListener("focus", open);
  button.addEventListener("blur", scheduleClose);
  button.addEventListener("click", event => {
    event.stopPropagation();
    if (pinned) close();
    else {
      open();
      pinned = Boolean(panel);
    }
  });
}

export function spellProgression(item, config, ActorClass) {
  const casting = item.spellcasting;
  const model = config.spellcasting?.[casting?.type];
  if (!casting?.progression || casting.progression === "none" || !model?.slots ||
      typeof model.calculateSlots !== "function" || typeof ActorClass.computeClassProgression !== "function") return null;

  const rows = [];
  const ranks = new Set();
  for (let level = 1; level <= config.maxLevel; level++) {
    const progression = { [casting.type]: 0 };
    // Match dnd5e's class-journal calculation, including subclass and custom progression rules.
    ActorClass.computeClassProgression(progression, item, { spellcasting: { ...casting, levels: level } });
    const slots = model.calculateSlots(progression[casting.type]);
    for (const rank of Object.keys(slots)) if (slots[rank] > 0) ranks.add(Number(rank));
    rows.push(slots);
  }
  if (!ranks.size) return null;
  return { rows, ranks: [...ranks].sort((a, b) => a - b), single: model.isSingleLevel, label: model.label };
}

function renderProgression(item, { rows, ranks, single, label }) {
  const panel = document.createElement("section");
  panel.className = "kg-spell-progression";
  panel.setAttribute("aria-label", item.name + " spell slot progression");
  panel.tabIndex = 0;
  const heading = document.createElement("h3");
  heading.textContent = item.name + " spell slot progression";
  const caption = document.createElement("p");
  const current = item.system.levels;
  const ordinal = new Intl.PluralRules("en", { type: "ordinal" });
  const rankLabel = rank => rank + ({ one: "st", two: "nd", few: "rd", other: "th" })[ordinal.select(rank)];
  const summary = Object.entries(rows[current - 1] ?? {}).filter(([, count]) => count > 0)
    .map(([rank, count]) => count + " x " + rankLabel(Number(rank))).join(", ");
  const type = single && label ? game.i18n.localize(label) + " | " : "";
  caption.textContent = type + "Level " + current + " | " + (summary || "No spell slots") + " | Class only";
  const table = document.createElement("table");
  table.setAttribute("aria-label", "Spell slots per class level and spell rank");
  const header = table.createTHead().insertRow();
  for (const text of ["Class level", ...(single ? ["Slots", "Slot level"] : ranks.map(rankLabel))]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = text;
    header.append(cell);
  }
  const body = table.createTBody();
  for (const [index, slots] of rows.entries()) {
    const level = index + 1;
    const row = body.insertRow();
    const levelCell = document.createElement("th");
    levelCell.scope = "row";
    levelCell.textContent = level;
    row.append(levelCell);
    if (level === current) {
      row.className = "kg-spell-current";
      levelCell.setAttribute("aria-label", "Level " + level + ", current class level");
    }
    const [[rank, count] = []] = Object.entries(slots).filter(([, amount]) => amount > 0);
    const values = single ? [count, rank ? rankLabel(Number(rank)) : null] : ranks.map(r => slots[r]);
    for (const value of values) row.insertCell().textContent = value || "-";
  }
  panel.append(heading, caption, table);
  return panel;
}
