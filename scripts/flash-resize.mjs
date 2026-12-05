// Flash Token Bar 5e (flash-rolls-5e): a token list that fits, and a pull tab to size it.
//
// Flash caps its token list at 60% of the window height less a margin and scrolls the rest, so 7 tokens on a 1080p
// screen already scroll. Here the list fits its tokens up to nearly the window's height (styles/flash-resize.css), and a
// pull tab in the bar's lower right corner sets the list's height by dragging. Docked at the bottom of the screen, the
// bar grows upward, so dragging the tab up makes it taller; floating, dragging down does. Double-click the tab to go
// back to fitting the tokens. The height is kept per user and device. Vertical layout only (the horizontal bar is one row).
// Flash's files are not changed. Checked against Flash Token Bar 5e 1.30.9.

const MODULE_ID = "kg-qol";
const MENU = "flash-rolls-menu";
const KEY = "flashListHeight";
const MIN = 60;

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, KEY, { scope: "client", config: false, type: Number, default: 0 });
});

const height = () => { try { return Number(game.settings.get(MODULE_ID, KEY)) || 0; } catch { return 0; } };

function apply(menu, h = height()) {
  menu.classList.toggle("kg-flash-sized", h > 0);
  if (h > 0) menu.style.setProperty("--kg-flash-list-h", `${Math.round(h)}px`);
  else menu.style.removeProperty("--kg-flash-list-h");
}

/** Docked to the bottom of the screen (Flash's default place, or its bottom dock), the bar grows upward. */
function growsUp(menu) {
  if (menu.classList.contains("docked-right") || menu.classList.contains("docked-bottom")) return true;
  if (menu.parentElement?.id === "ui-bottom") return true;
  return !menu.style.top || (menu.style.top === "auto");
}

function addGrip(menu) {
  apply(menu);
  const content = menu.querySelector(".main-content");
  if (!content || content.querySelector(":scope > .kg-flash-grip")) return;
  const grip = document.createElement("div");
  grip.className = "kg-flash-grip";
  grip.dataset.tooltip = "Drag to size the token list. Double-click: fit the tokens.";
  grip.setAttribute("aria-label", "Resize the token list");
  content.append(grip);

  grip.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const list = menu.querySelector("li.actor-list");
    if (!list) return;
    event.preventDefault();
    event.stopPropagation();
    grip.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    const startH = list.getBoundingClientRect().height;
    const up = growsUp(menu);
    const max = Math.max(MIN, window.innerHeight - 140);
    let h = startH;
    const move = (e) => {
      const dy = e.clientY - startY;
      h = Math.min(Math.max(startH + (up ? -dy : dy), MIN), max);
      apply(menu, h);
    };
    const end = () => {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", end);
      grip.removeEventListener("pointercancel", end);
      game.settings.set(MODULE_ID, KEY, Math.round(h));
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  });

  grip.addEventListener("dblclick", (event) => {
    event.preventDefault();
    event.stopPropagation();
    game.settings.set(MODULE_ID, KEY, 0);
    apply(menu, 0);
  });
}

Hooks.on("renderApplicationV2", (app) => {
  if (app?.id !== MENU) return;
  const menu = app.element ?? document.getElementById(MENU);
  if (menu) addGrip(menu);
});
