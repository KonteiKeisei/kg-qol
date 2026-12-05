// Flash Token Bar 5e (flash-rolls-5e): a bar that fits its tokens, and a pull tab to size it.
//
// Flash caps its bar and scrolls the rest: the horizontal bar at 40% of the window width (400 to 800 px), the
// vertical token list at 60% of the window height less a margin. So 6 or 7 tokens already scroll. Here the bar fits
// its tokens up to nearly the whole window (styles/flash-resize.css), and a pull tab in the bar's lower right corner
// sizes it by dragging: the width of the horizontal bar, the height of the vertical list. The tab follows the pointer
// however the bar is placed (floating, centred or docked): it measures which way the bar grows when the drag starts.
// Double-click the tab to go back to fitting the tokens. Sizes are kept per user and device, one per layout.
// Flash's files are not changed. Checked against Flash Token Bar 5e 1.30.9.

const MODULE_ID = "kg-qol";
const MENU = "flash-rolls-menu";
const KEYS = { horizontal: "flashBarWidth", vertical: "flashListHeight" };
const MIN = { horizontal: 200, vertical: 60 };

Hooks.once("init", () => {
  for (const key of Object.values(KEYS)) game.settings.register(MODULE_ID, key, { scope: "client", config: false, type: Number, default: 0 });
});

const layoutOf = (menu) => (menu.dataset.layout === "horizontal" ? "horizontal" : "vertical");
const saved = (layout) => { try { return Number(game.settings.get(MODULE_ID, KEYS[layout])) || 0; } catch { return 0; } };
const part = (menu) => menu.querySelector(":scope > div[data-application-part=main]");

function apply(menu, layout = layoutOf(menu), size = saved(layout)) {
  menu.classList.toggle("kg-flash-sized", size > 0);
  const prop = layout === "horizontal" ? "--kg-flash-bar-w" : "--kg-flash-list-h";
  menu.style.removeProperty("--kg-flash-bar-w");
  menu.style.removeProperty("--kg-flash-list-h");
  if (size > 0) menu.style.setProperty(prop, `${Math.round(size)}px`);
}

/** The element whose size the tab sets, and its size now. */
function target(menu, layout) {
  const el = layout === "horizontal" ? part(menu) : menu.querySelector("li.actor-list");
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { el, size: layout === "horizontal" ? r.width : r.height };
}

/** How far the grip moves (along the drag axis) per pixel the bar grows: 1 one-sided, 0.5 centred, 0 or less the other way. */
function measureGrowth(menu, layout, grip, start) {
  const edge = () => { const r = grip.getBoundingClientRect(); return layout === "horizontal" ? r.right : r.bottom; };
  const before = edge();
  apply(menu, layout, start + 20);
  const after = edge();
  apply(menu, layout, start);
  return (after - before) / 20;
}

function addGrip(menu) {
  apply(menu);
  const content = menu.querySelector(".main-content");
  if (!content || content.querySelector(":scope > .kg-flash-grip")) return;
  const grip = document.createElement("div");
  grip.className = "kg-flash-grip";
  grip.dataset.tooltip = "Drag to size the bar. Double-click: fit the tokens.";
  grip.setAttribute("aria-label", "Resize the token bar");
  content.append(grip);

  grip.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const layout = layoutOf(menu);
    const t = target(menu, layout);
    if (!t) return;
    event.preventDefault();
    event.stopPropagation();
    grip.setPointerCapture(event.pointerId);
    const horizontal = layout === "horizontal";
    const startPos = horizontal ? event.clientX : event.clientY;
    const start = t.size;
    // Grows away from the pointer's side (docked to the bottom or right): drag the other way to grow.
    let rate = measureGrowth(menu, layout, grip, start);
    if (Math.abs(rate) < 0.25) rate = -1;
    const max = horizontal ? window.innerWidth - 80 : window.innerHeight - 140;
    let size = start;
    const move = (e) => {
      const d = (horizontal ? e.clientX : e.clientY) - startPos;
      size = Math.min(Math.max(start + (d / rate), MIN[layout]), max);
      apply(menu, layout, size);
    };
    const end = () => {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", end);
      grip.removeEventListener("pointercancel", end);
      game.settings.set(MODULE_ID, KEYS[layout], Math.round(size));
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  });

  grip.addEventListener("dblclick", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const layout = layoutOf(menu);
    game.settings.set(MODULE_ID, KEYS[layout], 0);
    apply(menu, layout, 0);
  });
}

Hooks.on("renderApplicationV2", (app) => {
  if (app?.id !== MENU) return;
  const menu = app.element ?? document.getElementById(MENU);
  if (menu) addGrip(menu);
});
