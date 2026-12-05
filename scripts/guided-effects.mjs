import { catalog, valueGuide } from "./effect-field-guide.mjs";

const installed = new WeakSet();

Hooks.once("init", () => {
  game.settings.register("kg-qol", "guidedEffects", {
    name: "Guided Active Effect changes",
    hint: "Search attribute keys by what they do and show value guidance in D&D 5e effect sheets.",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true
  });
});

Hooks.on("renderActiveEffectConfig", enhance);
Hooks.on("renderDAEActiveEffectConfig", enhance);

function enhance(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || game.system.id !== "dnd5e" || !game.settings.get("kg-qol", "guidedEffects")) return;
  const effect = app.document ?? app.object;
  if (effect?.documentName !== "ActiveEffect" || app.isEditable === false) return;
  for (const key of root.querySelectorAll('input[name^="changes."][name$=".key"]')) {
    if (!installed.has(key) && !key.disabled && !key.readOnly) installRow(app, key);
  }
}

function installRow(app, key) {
  const prefix = key.name.slice(0, -3);
  const form = key.form;
  const mode = form?.elements.namedItem(prefix + "mode");
  let value = form?.elements.namedItem(prefix + "value");
  if (!(mode instanceof HTMLSelectElement) ||
      !(value instanceof HTMLInputElement || value instanceof HTMLTextAreaElement || value instanceof HTMLSelectElement) ||
      mode.disabled || value.disabled || value.readOnly) return;

  installed.add(key);
  const originalKey = key.value;
  const originalChoices = value instanceof HTMLSelectElement
    ? [...value.options].map(option => [option.value, option.label]) : [];
  const source = (app.document ?? app.object)?.changes?.[Number(prefix.split(".")[1])];
  const rowKey = document.createElement("div");
  rowKey.className = "kg-effect-key";
  key.before(rowKey);
  rowKey.append(key);
  const browse = document.createElement("button");
  browse.type = "button";
  browse.textContent = "Browse";
  browse.title = "Search attributes by what they do";
  rowKey.append(browse);

  const picker = document.createElement("select");
  picker.className = "kg-effect-value";
  picker.setAttribute("aria-label", "Known effect values");
  value.before(picker);
  let activeKey = key.value;
  let guide;

  function applyMode() {
    if (guide.mode !== undefined && [...mode.options].some(option => option.value === String(guide.mode))) {
      mode.value = String(guide.mode);
      const priority = form.elements.namedItem(prefix + "priority");
      if (priority instanceof HTMLInputElement) priority.placeholder = String(guide.mode * 10);
    }
  }

  function refresh(text, keyChanged) {
    guide = valueGuide(app, key.value, key.value === originalKey ? originalChoices : []);
    if (keyChanged) {
      const previous = mode.value;
      mode.replaceChildren(...Object.entries(CONST.ACTIVE_EFFECT_MODES).map(([name, number]) =>
        new Option(game.i18n.localize("EFFECT.MODE_" + name), number)
      ));
      if (previous) mode.value = previous;
      applyMode();
      if (mode.selectedIndex < 0) mode.selectedIndex = 0;
    }

    if (value instanceof HTMLSelectElement) {
      const input = document.createElement("input");
      input.type = "text";
      input.name = value.name;
      input.dataset.dtype = "String";
      value.replaceWith(input);
      value = input;
    }
    value.value = text;
    value.title = guide.hint;
    if (guide.hint) value.dataset.tooltip = guide.hint;
    else delete value.dataset.tooltip;
    picker.title = guide.hint;
    picker.hidden = !guide.choices.length;
    const matching = guide.choices.findIndex(([choice]) => choice === text);
    const custom = guide.freeform || (Boolean(text) && matching === -1);
    const choices = guide.choices.map(([, label], index) => new Option(label, String(index)));
    picker.replaceChildren(new Option("Choose a value", ""), ...choices);
    picker.options[0].disabled = true;
    if (custom) picker.add(new Option("Enter a custom value", "custom"));
    picker.value = matching >= 0 ? String(matching) : text && custom ? "custom" : "";
    value.hidden = !picker.hidden && picker.value !== "custom";
  }

  picker.addEventListener("change", () => {
    const custom = picker.value === "custom";
    const choice = guide.choices[Number(picker.value)];
    value.hidden = !custom;
    if (choice && !custom) value.value = choice[0];
    applyMode();
    if (custom) value.focus();
  });

  key.addEventListener("change", () => {
    if (key.value === activeKey) return;
    activeKey = key.value;
    refresh("", true);
  });

  browse.addEventListener("click", async () => {
    app.daeFieldBrowser?.hideBrowser?.();
    const selected = await browseAttributes(catalog(app), key.value);
    if (!selected || !key.isConnected) return;
    const changed = selected !== activeKey;
    key.value = activeKey = selected;
    refresh(changed ? "" : value.value, changed);
    if (picker.hidden) value.focus();
    else picker.focus();
  });

  const saved = source?.key === originalKey && originalChoices.length
    ? String(source.value ?? "") : value.value;
  refresh(saved, false);
}

function browseAttributes(fields, initialKey) {
  let selected = initialKey;
  const content = `
    <div class="kg-effect-browser">
      <input type="search" placeholder="Search attributes" aria-label="Search attributes" autofocus>
      <label class="kg-effect-browser-key">Attribute key <input type="text" autocomplete="off"></label>
      <div class="kg-effect-results" aria-label="Matching attributes"></div>
    </div>`;
  return foundry.applications.api.DialogV2.wait({
    window: { title: "Attributes", icon: "fa-solid fa-list" },
    position: { width: 560 },
    modal: true,
    content,
    buttons: [
      { action: "use", label: "Use attribute", callback: () => selected.trim() },
      { action: "cancel", label: "Cancel", callback: () => false }
    ],
    render: (_event, dialog) => {
      const root = dialog.element.querySelector(".kg-effect-browser");
      const search = root.querySelector('input[type="search"]');
      const manual = root.querySelector('input[type="text"]');
      const results = root.querySelector(".kg-effect-results");
      manual.value = selected;

      function draw() {
        const query = search.value.toLowerCase().trim();
        const terms = query.split(/\s+/).filter(Boolean);
        const matches = fields.filter(field => terms.every(term => field.search.includes(term)));
        const ranked = query ? matches.sort((a, b) => rank(b, query) - rank(a, query)) : matches;
        results.replaceChildren();
        const groups = new Map();
        for (const field of ranked.slice(0, 150)) {
          if (!groups.has(field.group)) {
            const section = document.createElement("section");
            const heading = document.createElement("h3");
            heading.textContent = field.group;
            section.append(heading);
            results.append(section);
            groups.set(field.group, section);
          }
          const button = document.createElement("button");
          button.type = "button";
          button.setAttribute("aria-pressed", String(field.key === selected));
          const name = document.createElement("strong");
          name.textContent = field.name;
          const key = document.createElement("code");
          key.textContent = field.key;
          button.append(name, key);
          if (field.description) {
            const description = document.createElement("span");
            description.textContent = field.description;
            button.append(description);
          }
          button.addEventListener("click", () => {
            results.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
            button.setAttribute("aria-pressed", "true");
            manual.value = selected = field.key;
          });
          groups.get(field.group).append(button);
        }
        if (!matches.length || matches.length > 150) {
          const message = document.createElement("p");
          message.textContent = matches.length ? "Showing 150 matches. Refine the search to see more." : "No matching attributes.";
          results.append(message);
        }
      }

      manual.addEventListener("input", () => {
        selected = manual.value;
        draw();
      });
      search.addEventListener("input", draw);
      draw();
    }
  });
}

function rank(field, query) {
  if (field.key.toLowerCase() === query) return 4;
  const name = field.name.toLowerCase();
  if (name === query) return 3;
  if (name.startsWith(query)) return 2;
  return name.includes(query) ? 1 : 0;
}
