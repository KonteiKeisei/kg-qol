const FLASH = "flash-rolls-5e";
const EPIC = "epic-rolls-5e";
const KG = "kg-qol";
const requestType = {
  ability: "check", abilitycheck: "check", check: "check",
  save: "save", savingthrow: "save", skill: "skill", tool: "tool"
};
const actorMethod = {
  check: ["rollAbilityCheck", "ability"], save: ["rollSavingThrow", "ability"],
  skill: ["rollSkill", "skill"], tool: ["rollToolCheck", "tool"]
};
const flash = () => game.modules.get(FLASH)?.api ?? globalThis.FlashAPI;
const epic = () => ui.EpicRolls5e;
const flashSetting = key => game.settings.get(FLASH, key);
const publicRoll = () => CONST.DICE_ROLL_MODES.PUBLIC;
const patched = new WeakSet();
let presenting = false;
let bannerRequest = 0;

const appearance = {
  epicRollWidth: { label: "Presentation width", property: "width", min: 35, max: 100, default: 100, unit: "vw" },
  epicRollHeight: { label: "Presentation height", property: "height", min: 15, max: 85, default: 30, unit: "vh" },
  epicRollCardHeight: { label: "Roll card height", property: "card-height", min: 8, max: 35, default: 22, unit: "vh" },
  epicRollBannerX: { label: "Horizontal image focus", property: "focus-x", min: 0, max: 100, default: 50, unit: "%" },
  epicRollBannerY: { label: "Vertical image focus", property: "focus-y", min: 0, max: 100, default: 50, unit: "%" },
  epicRollSaturation: { label: "Saturation (%)", property: "saturation", min: 0, max: 250, default: 100, unit: "%" },
  epicRollBrightness: { label: "Brightness (%)", property: "brightness", min: 0, max: 200, default: 100, unit: "%" },
  epicRollContrast: { label: "Contrast (%)", property: "contrast", min: 0, max: 200, default: 100, unit: "%" },
  epicRollHue: { label: "Hue shift (degrees)", property: "hue", min: -180, max: 180, default: 0, unit: "deg" },
  epicRollSepia: { label: "Sepia (%)", property: "sepia", min: 0, max: 100, default: 0, unit: "%" },
  epicRollBlur: { label: "Image blur (px)", property: "blur", min: 0, max: 16, default: 0, unit: "px" }
};
const bannerFits = { cover: "Fill", contain: "Fit", "100% 100%": "Stretch" };
const audioOptions = {
  epicRollLoopMusic: "Loop main roll music",
  epicRollFadeInMusic: "Fade in main roll music"
};
const bannerKeys = ["epicRollBanner", "epicRollBannerFit", ...Object.keys(appearance)];
const editorKeys = [...bannerKeys, ...Object.keys(audioOptions)];

Hooks.once("init", () => {
  if (game.modules.get(EPIC)?.active) {
    game.settings.registerMenu(KG, "epicRollAppearance", {
      name: "Epic Rolls appearance",
      label: "Open appearance editor",
      hint: "Preview and edit the roll panel and banner for everyone in this world.",
      icon: "fa-solid fa-sliders",
      restricted: true,
      type: EpicAppearanceEditor
    });
  }
  game.settings.register(KG, "epicRollBanner", {
    name: "Epic Rolls banner image",
    hint: "Image for all Epic Rolls in this world. Clear the path to restore the default.",
    scope: "world",
    config: false,
    type: String,
    filePicker: "image",
    default: "",
    onChange: applyBanner
  });
  for (const [key, control] of Object.entries(appearance)) {
    game.settings.register(KG, key, {
      name: `Epic Rolls: ${control.label}`,
      scope: "world",
      config: false,
      type: Number,
      range: { min: control.min, max: control.max, step: 1 },
      default: control.default,
      onChange: value => applyAppearance(control, value)
    });
  }
  game.settings.register(KG, "epicRollBannerFit", {
    name: "Epic Rolls: Image fit",
    hint: "Fill crops the image to cover the banner. Fit shows the entire image.",
    scope: "world",
    config: false,
    type: String,
    choices: bannerFits,
    default: "cover",
    onChange: applyBannerFit
  });
  for (const [key, name] of Object.entries(audioOptions)) {
    game.settings.register(KG, key, { name, scope: "world", config: false, type: Boolean, default: false });
  }
});

class EpicAppearanceEditor extends foundry.applications.api.DialogV2 {
  constructor() {
    const controls = Object.entries(appearance).map(([key, control]) => `
      <label class="kg-epic-slider">
        <span>${control.label}</span>
        <input type="range" name="${key}" min="${control.min}" max="${control.max}" step="1">
        <output></output>
      </label>`).join("");
    const fits = Object.entries(bannerFits).map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
    const audioControls = Object.entries(audioOptions).map(([key, label]) =>
      `<label><input type="checkbox" name="${key}"> ${label}</label>`).join("");
    super({
      id: "kg-qol-epic-appearance",
      classes: ["kg-epic-editor"],
      window: { title: "Epic Rolls appearance", resizable: true },
      position: { width: Math.min(1050, innerWidth - 32), height: "auto" },
      content: `
        <div class="kg-epic-editor-layout">
          <section class="kg-epic-preview-column" aria-label="Live preview">
            <div class="kg-epic-preview-stage">
              <div class="epic-roll-container">
                <div class="kg-epic-preview-content">
                  <div class="kg-epic-preview-portraits" aria-hidden="true"></div>
                </div>
              </div>
            </div>
            <p class="kg-epic-preview-status" role="status"></p>
          </section>
          <section class="kg-epic-editor-controls" aria-label="Appearance controls">
            <label for="kg-epic-banner-path">Banner image</label>
            <div class="kg-epic-image-path">
              <input id="kg-epic-banner-path" type="text" name="epicRollBanner" placeholder="Default banner">
              <button type="button" class="kg-epic-browse" aria-label="Browse banner images"><i class="fa-solid fa-folder-open"></i></button>
            </div>
            <label class="kg-epic-fit">Image fit <select name="epicRollBannerFit">${fits}</select></label>
            ${controls}
            ${audioControls}
          </section>
        </div>`,
      buttons: [
        { action: "cancel", label: "Cancel" },
        { action: "save", label: "Save", default: true, callback: async (_event, _button, dialog) => {
          const values = dialog.element.querySelector("form").elements;
          for (const key of editorKeys) {
            const input = values.namedItem(key);
            const value = key in audioOptions ? input.checked : key in appearance ? input.valueAsNumber : input.value.trim();
            if (value !== game.settings.get(KG, key)) await game.settings.set(KG, key, value);
          }
        } }
      ]
    });
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const form = this.element.querySelector("form");
    const stage = form.querySelector(".kg-epic-preview-stage");
    const status = form.querySelector(".kg-epic-preview-status");
    const path = form.elements.namedItem("epicRollBanner");
    for (const key of editorKeys) {
      const input = form.elements.namedItem(key);
      const value = game.settings.get(KG, key);
      if (key in audioOptions) input.checked = value;
      else input.value = value;
    }
    stage.style.aspectRatio = `${innerWidth} / ${innerHeight}`;
    const portraits = stage.querySelector(".kg-epic-preview-portraits");
    for (const actor of game.actors.filter(actor => actor.hasPlayerOwner && actor.img).slice(0, 3)) {
      const image = document.createElement("img");
      image.src = actor.img;
      image.alt = "";
      const card = document.createElement("div");
      card.className = "kg-epic-preview-card";
      const die = document.createElement("i");
      die.className = "fa-solid fa-dice-d20";
      card.append(image, die);
      portraits.append(card);
    }

    let imageRequest = 0;
    const refresh = key => {
      const control = appearance[key];
      const input = form.elements.namedItem(key);
      if (control) {
        const unit = { vw: "cqw", vh: "cqh" }[control.unit] ?? control.unit;
        stage.style.setProperty(`--kg-qol-epic-${control.property}`, `${input.value}${unit}`);
        input.nextElementSibling.value = `${input.value}${unit === control.unit ? unit : "%"}`;
      } else if (key === "epicRollBannerFit") {
        stage.style.setProperty("--kg-qol-epic-fit", input.value);
      }
    };
    const refreshImage = async () => {
      const request = ++imageRequest;
      const image = path.value.trim();
      stage.classList.remove("kg-qol-epic-banner");
      status.textContent = image ? "Loading image…" : "";
      if (!image) return;
      try {
        const url = await loadBanner(image);
        if (request !== imageRequest) return;
        stage.style.setProperty("--kg-qol-epic-banner", `url(${JSON.stringify(url)})`);
        stage.classList.add("kg-qol-epic-banner");
        status.textContent = "";
      } catch {
        if (request === imageRequest) status.textContent = "Image could not load. Check the path or choose a file.";
      }
    };

    let imageTimer;
    form.addEventListener("input", event => {
      if (event.target === path) {
        ++imageRequest;
        clearTimeout(imageTimer);
        imageTimer = setTimeout(refreshImage, 250);
      } else if (bannerKeys.includes(event.target.name)) refresh(event.target.name);
    });
    form.querySelector(".kg-epic-browse").addEventListener("click", () => {
      new CONFIG.ux.FilePicker({
        type: "image",
        current: path.value,
        callback: selected => {
          path.value = selected;
          clearTimeout(imageTimer);
          void refreshImage();
        }
      }).render({ force: true });
    });
    for (const key of bannerKeys) if (key !== "epicRollBanner") refresh(key);
    void refreshImage();
  }
}

async function loadBanner(image) {
  const alreadyAbsolute = /^(?:[a-z][a-z\d+.-]*:|\/\/|\/)/i.test(image);
  const url = new URL(alreadyAbsolute ? image : foundry.utils.getRoute(image), window.location.origin);
  const probe = new Image();
  probe.src = url.href;
  await probe.decode();
  return url.href;
}

function applyAppearance(control, value) {
  const number = Number.isFinite(value) ? Math.max(control.min, Math.min(control.max, value)) : control.default;
  document.documentElement.style.setProperty(`--kg-qol-epic-${control.property}`, `${number}${control.unit}`);
}

function applyBannerFit(value) {
  const fit = ["cover", "contain", "100% 100%"].includes(value) ? value : "cover";
  document.documentElement.style.setProperty("--kg-qol-epic-fit", fit);
}

async function applyBanner(path = game.settings.get(KG, "epicRollBanner")) {
  const request = ++bannerRequest;
  const root = document.documentElement;
  const image = path.trim();
  root.style.removeProperty("--kg-qol-epic-banner");
  root.classList.remove("kg-qol-epic-banner");
  if (!image || !game.modules.get(EPIC)?.active) return;

  try {
    // CSS resolves relative URLs in the consuming stylesheet. Anchor Foundry
    // data paths at the server route before passing them into the stylesheet.
    const url = await loadBanner(image);
    if (request !== bannerRequest) return;
    root.style.setProperty("--kg-qol-epic-banner", `url(${JSON.stringify(url)})`);
    root.classList.add("kg-qol-epic-banner");
  } catch (error) {
    if (request !== bannerRequest) return;
    console.warn("KG QoL | Could not load Epic Rolls banner:", image, error);
    if (game.user.isGM) {
      ui.notifications.warn(`Epic Rolls banner could not load: ${image}. Check the full path in the Foundry file picker.`);
    }
  }
}

Hooks.once("ready", () => {
  for (const [key, control] of Object.entries(appearance)) {
    applyAppearance(control, game.settings.get(KG, key));
  }
  applyBannerFit(game.settings.get(KG, "epicRollBannerFit"));
  applyBanner();
  if (game.modules.get(EPIC)?.active && epic()?.EpicRoll) patchEpic(epic().EpicRoll.prototype);
});

function canOffer(entries, rollMode) {
  return game.user.isGM && game.modules.get(FLASH)?.active && game.modules.get(EPIC)?.active &&
    epic()?.Socket?.dispatchEpicRoll && flash()?.calculateGroupRoll &&
    rollMode === publicRoll() && entries.length >= 2 &&
    entries.every(entry => entry.key && (entry.type in requestType || entry.type === "dice") &&
      !entry.hidden) &&
    new Set(entries.map(entry => entry.actor.uuid)).size === entries.length;
}

function participant(actor, type, key, tokenId = actor.token?.id ?? null) {
  const token = tokenId ? canvas.tokens?.get(tokenId)?.document : null;
  return {
    actor, type: type.toLowerCase(), key, tokenId,
    hidden: Boolean((token ?? actor.token)?.hidden),
    name: token?.name ?? actor.name
  };
}

// Flash uses unexported ApplicationV2 classes. Use the actual configured dialog
// instances so the standard Flash submit and validation paths still run.
Hooks.on("renderApplicationV2", app => {
  if (!game.user.isGM || !epic()?.requestRoll || patched.has(app)) return;

  if (app.id === "flash5e-contested-roll-dialog" && typeof app._executeContestedRolls === "function") {
    patched.add(app);
    const normal = app._executeContestedRolls;
    let choosing = false;
    app._executeContestedRolls = async function (config) {
      if (choosing) return;
      const entries = config.actors.map(row => {
        const [type, key] = row.rollType.split(/:(.*)/s);
        return participant(row.actor, type, key, row.tokenId);
      });
      if (entries.length !== 2 || !canOffer(entries, config.rollMode)) return normal.call(this, config);
      choosing = true;
      try {
        const choice = await choosePresentation(entries, config.hideNpcNames);
        if (choice === "flash") return await normal.call(this, config);
        if (choice === "epic") {
          await this.close();
          return await runPresentation(entries, { contested: true, flavor: config.flavor });
        }
      } finally {
        choosing = false;
      }
    };
    return;
  }

  if (typeof app.constructor.initConfiguration !== "function" || typeof app._finalizeRolls !== "function" ||
      !app.rollTypeString || !Array.isArray(app.actors) || app.actors.length < 2) return;
  if (app.options.groupRollId || app.options.fromMidiWorkflow) return;
  patched.add(app);

  const close = app.close;
  let choosing = false;
  app.close = async function (...args) {
    if (choosing) return;
    if (!args[0]?.dnd5e?.submitted) return close.apply(this, args);
    const roll = this.rolls?.[0];
    if (!roll) return close.apply(this, args);

    const entries = this.actors.map(actor => participant(actor, this.rollTypeString, this.rollKey));
    if (!canOffer(entries, this.message?.rollMode)) return close.apply(this, args);

    choosing = true;
    try {
      const choice = await choosePresentation(entries);
      if (choice === "flash") return await close.apply(this, args);
      const config = {
        dc: Number(roll.options?.target) || null,
        advantage: roll.options?.advantageMode === CONFIG.Dice.D20Roll.ADV_MODE.ADVANTAGE,
        disadvantage: roll.options?.advantageMode === CONFIG.Dice.D20Roll.ADV_MODE.DISADVANTAGE,
        situational: roll.data?.situational,
        ability: this.config?.ability
      };
      // A non-submit close clears the system's rolls before Flash's close listener reads them.
      const closed = await close.call(this, { ...args[0], dnd5e: { ...args[0].dnd5e, submitted: false } });
      if (choice === "epic") await runPresentation(entries, config);
      return closed;
    } finally {
      choosing = false;
    }
  };
});

async function choosePresentation(entries, hideNpcNames = false) {
  const clients = game.users.filter(user => user.active && !user.isGM);
  const hiddenFromPlayers = entries.some(({ actor }) =>
    (hideNpcNames && actor.type === "npc") ||
    (flashSetting("group-roll-npc-hidden") &&
      clients.some(user => !actor.testUserPermission(user, CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED))));
  return foundry.applications.api.DialogV2.wait({
    window: { title: "Roll presentation" },
    content: hiddenFromPlayers
      ? "<p>Epic shows all participants and their rolls to connected players, including actors Flash would hide. Choose Flash to keep that visibility.</p>"
      : "<p>Choose how to run this roll.</p>",
    buttons: [
      { action: "epic", label: hiddenFromPlayers ? "Roll publicly in Epic" : "Roll in Epic", callback: () => "epic" },
      { action: "flash", label: "Roll normally", default: true, callback: () => "flash" }
    ],
    rejectClose: false
  });
}

function epicType(entry) {
  return entry.type === "dice" ? "custom.formula" : `${requestType[entry.type]}.${entry.key}`;
}

function calculate(options, totals, actors) {
  return flash().calculateGroupRoll({
    method: options.method, dc: options.dc, rollType: options.rollType, rollKey: options.rollKey,
    actors: actors.map(actor => game.actors.get(actor.id) ?? actor),
    rollResults: actors.map(actor => ({ actorId: actor.id, actorName: actor.name, total: totals[actor.uuid] }))
  });
}

async function runPresentation(entries, config) {
  if (presenting || epic()._currentRoll) {
    ui.notifications.warn("An Epic Roll is already open. Finish it before starting another.");
    return;
  }
  presenting = true;
  try {
    const actors = entries.map(entry => entry.actor);
    const [first, second] = entries;
    const options = {
      ...config,
      method: Number(flashSetting("group-roll-result-mode")) || 1,
      rollType: first.type,
      rollKey: first.key,
      showGroupCalculation: config.contested || requestType[first.type] !== "save" ||
        flashSetting("group-calculation-for-saves"),
      showResult: config.contested || flashSetting("show-group-result-to-players"),
      ...(config.contested && { contestantNames: entries.map(entry => entry.name) }),
      formulas: Object.fromEntries(entries.filter(entry => entry.type === "dice").map(entry => [entry.actor.uuid, entry.key]))
    };
    if (!config.contested && options.method === 3) {
      const empty = Object.fromEntries(actors.map(actor => [actor.uuid, 0]));
      const leaderId = calculate({ ...options, dc: options.dc ?? 0 }, empty, actors)?.details?.leaderActorId;
      options.leader = actors.find(actor => actor.id === leaderId)?.uuid;
      if (!options.leader) throw new Error("Flash could not select a group leader.");
    }

    const dispatch = epic().Socket.dispatchEpicRoll({
      actors: (config.contested ? [first.actor] : actors).map(actor => actor.uuid),
      contestants: config.contested ? [second.actor.uuid] : [],
      type: epicType(first),
      contest: config.contested ? epicType(second) : "",
      options: {
        kgFlash: options, DC: options.dc, showDC: Boolean(flashSetting("show-group-dc-to-players")),
        showRollResults: true, noMessage: true, autoColor: true,
        customLabel: config.contested ? `${first.name} vs ${second.name}` : "",
        rollSettings: actors.map(actor => ({
          uuid: actor.uuid, advantage: Boolean(config.advantage), disadvantage: Boolean(config.disadvantage)
        }))
      }
    });
    // The local Epic instance owns the completion promise. Socket acknowledgments
    // only cover launch, so a long roll can finish after the socket timeout.
    const session = epic()._currentRoll;
    void dispatch.catch(error => console.warn("KG QoL | Epic launch acknowledgment failed", error));
    if (!session?.rollData.options.kgFlash) throw new Error("Epic did not start a local session.");
    const outcome = await session.promise;
    if (outcome?.canceled) return;
    if (!outcome?.results || outcome.results.length !== entries.length) throw new Error("Epic returned an incomplete set of results.");
    await postResult(entries, options, outcome.results);
  } catch (error) {
    console.error("KG QoL | Flash Epic Roll failed", error);
    ui.notifications.error("The Epic Roll could not finish. See the console for details.");
  } finally {
    presenting = false;
  }
}

function patchEpic(proto) {
  const { _onRender, _onClickAdvDis, update, roll, computeSuccess } = proto;
  patchEpicAudio(proto);

  proto._onRender = function (...args) {
    // Epic's update and recovery paths expect a roll icon even on spectator cards.
    for (const badge of this.element.querySelectorAll(".actor-card[data-uuid] .roll-badge")) {
      const rollButton = badge.querySelector(".roll");
      if (!rollButton) {
        const placeholder = document.createElement("i");
        placeholder.className = "roll er5e-hidden";
        placeholder.hidden = true;
        badge.querySelector(".roll-result").prepend(placeholder);
      }
    }
    const result = _onRender.apply(this, args);
    for (const control of this.element.querySelectorAll("span.adv, span.dis")) {
      const canRoll = fromUuidSync(control.closest(".actor-card").dataset.uuid)?.isOwner;
      control.setAttribute("role", "button");
      control.setAttribute("aria-label", control.classList.contains("adv") ? "Advantage" : "Disadvantage");
      control.setAttribute("aria-pressed", String(control.classList.contains("active")));
      control.setAttribute("aria-disabled", String(!canRoll));
      if (!canRoll) continue;
      control.tabIndex = 0;
      control.addEventListener("keydown", event => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        this._onClickAdvDis(event);
      });
    }
    refreshLeader(this);
    return result;
  };

  proto._onClickAdvDis = function (event) {
    const control = event.currentTarget;
    if (!fromUuidSync(control.closest(".actor-card").dataset.uuid)?.isOwner) return;
    _onClickAdvDis.call(this, event);
    for (const modifier of control.closest(".roll-badge").querySelectorAll("span.adv, span.dis")) {
      modifier.setAttribute("aria-pressed", String(modifier.classList.contains("active")));
    }
  };

  proto.update = function (data) {
    const leader = this.rollOptions.kgFlash?.leader;
    if (leader && data.uuid !== leader && !Object.hasOwn(this._results, leader)) return;
    const result = update.call(this, data);
    refreshLeader(this);
    return result;
  };

  proto.computeSuccess = function () {
    const options = this.rollOptions.kgFlash;
    if (!options) return computeSuccess.call(this);
    if (!options.showGroupCalculation || (!options.showResult && !game.user.isGM)) return;
    if (options.contested) {
      const left = this._results[this.actors[0].uuid];
      const right = this._results[this.contestants[0].uuid];
      if (left !== right) return left > right;
      return;
    }
    if (options.dc != null) return calculate(options, this._results, this.actors)?.success;
  };

  proto.roll = async function (event) {
    const options = this.rollOptions.kgFlash;
    if (!options) return roll.call(this, event);
    const card = event.currentTarget.closest(".actor-card");
    const uuid = card.dataset.uuid;
    if (options.leader && uuid !== options.leader && !Object.hasOwn(this._results, options.leader)) return;
    const actor = fromUuidSync(uuid);
    if (!actor?.isOwner || Object.hasOwn(this._results, uuid) || card.dataset.kgRolling) return;

    const [type, key] = (this.contestants.some(entry => entry.uuid === uuid) ? this.contest : this.type).split(".");
    const advantage = Boolean(card.querySelector(".adv.active"));
    const disadvantage = Boolean(card.querySelector(".dis.active"));
    const configure = event.shiftKey && !advantage && !disadvantage;
    card.dataset.kgRolling = "true";
    epic().Socket.toggleRollButton({ uuid, rolling: true });
    try {
      let result;
      if (type === "custom") {
        result = await new Roll(options.formulas[uuid], actor.getRollData()).evaluate();
      } else {
        const [method, selection] = actorMethod[type];
        const situational = options.situational;
        const data = situational ? { situational } : {};
        result = await actor[method]({
          [selection]: key,
          ...((type === "skill" || type === "tool") && options.ability ? { ability: options.ability } : {}),
          event: configure ? event : null,
          rolls: [{
            data, parts: situational ? ["@situational"] : [],
            options: { advantage, disadvantage, target: options.dc ?? undefined }
          }]
        }, { configure }, { rollMode: publicRoll(), create: false });
        result = Array.isArray(result) ? result[0] : result;
      }
      if (!result) return;
      if (game.dice3d) {
        try {
          await game.dice3d.showForRoll(result, game.user, true);
        } catch (error) {
          console.warn("KG QoL | Dice So Nice animation failed", error);
        }
      }
      epic().Socket.updateEpicRoll({
        uuid, value: result.total, rollData: result.toJSON(),
        isCritical: result.isCritical, isFumble: result.isFumble
      });
    } catch (error) {
      console.error("KG QoL | Epic participant roll failed", error);
      ui.notifications.error("The roll failed. You can try again.");
    } finally {
      delete card.dataset.kgRolling;
      if (epic()._currentRoll === this) epic().Socket.toggleRollButton({ uuid, rolling: false });
    }
  };
}

function patchEpicAudio(proto) {
  const close = proto.close;
  const introTracks = new WeakMap();
  const outcomeTracks = new WeakMap();
  const fadeMs = 250;
  const resultLingerMs = 700;
  const source = key => game.settings.get(EPIC, key);
  const audioError = error => console.warn("KG QoL | Epic Roll audio:", error);
  async function loadTrack(src) {
    const sound = game.audio.create({ src, context: game.audio.interface, singleton: false });
    await sound.load();
    return sound;
  }

  async function stopIntro(app) {
    const track = introTracks.get(app);
    introTracks.delete(app);
    try {
      const sound = await track;
      await sound?.stop({ fade: fadeMs });
    } catch (error) {
      audioError(error);
    }
  }

  proto.executeIntroAnimation = async function (html) {
    const intro = source("introSound");
    if (intro) {
      const loop = game.settings.get(KG, "epicRollLoopMusic");
      const fade = game.settings.get(KG, "epicRollFadeInMusic") ? 350 : 0;
      introTracks.set(this, loadTrack(intro).then(async sound => {
        if (!introTracks.has(this)) return;
        await sound.play({ volume: 0.8, loop, fade });
        return sound;
      }).catch(audioError));
    }
    const tracks = new Map();
    for (const src of new Set([source("successSound"), source("failureSound")])) {
      if (src) tracks.set(src, loadTrack(src).catch(audioError));
    }
    outcomeTracks.set(this, tracks);

    const title = html.querySelector(".intro-text");
    await Promise.allSettled(title.getAnimations().map(animation => animation.finished));
    if (!html.isConnected || this._ending) return;
    title.remove();
    const container = html.querySelector(".actor-cards");
    container.classList.remove("er5e-hidden");
    const cards = [...container.querySelectorAll(".actor-card")];
    cards.forEach((card, index) => card.animate(
      [{ transform: `translateX(-${100 * (index + 1)}vw)` }, { transform: "translateX(0)" }],
      { duration: 700, easing: "ease-in-out", fill: "forwards", delay: (cards.length - index) * 150 }
    ));
  };

  proto.executeOutroAnimation = async function (html, isSuccess) {
    const decisive = typeof isSuccess === "boolean";
    const contest = this.rollOptions.kgFlash?.contested;
    const showOutcome = this.rollOptions.showRollResults && (decisive || contest);
    const src = showOutcome && decisive && source(isSuccess ? "successSound" : "failureSound");
    const transition = stopIntro(this);
    const container = html.querySelector(".actor-cards");
    const cards = [...container.querySelectorAll(".actor-card")];
    // Start the audio fade above and hold the completed cards independently.
    const linger = new Promise(resolve => setTimeout(resolve, resultLingerMs));
    const removeCards = linger.then(async () => {
      if (!html.isConnected) return;
      await Promise.allSettled(cards.map(card => card.animate(
        [{ opacity: getComputedStyle(card).opacity }, { opacity: 0 }],
        { duration: 240, easing: "ease-out", fill: "forwards" }
      ).finished));
      container.remove();
    });
    await transition;
    if (!html.isConnected) return;

    let remaining = 500;
    if (showOutcome) {
      let sound;
      if (src) {
        try {
          sound = await (outcomeTracks.get(this)?.get(src) ?? loadTrack(src));
          if (!html.isConnected) return;
          await sound?.play({ volume: 0.8 });
        } catch (error) {
          sound = undefined;
          audioError(error);
        }
      }
      await linger;
      if (!html.isConnected) return;
      remaining = sound && Number.isFinite(sound.duration)
        ? Math.max(0, (sound.duration - (sound.currentTime ?? 0)) * 1000)
        : 3500;
      const title = html.querySelector(".outro-text");
      if (contest) {
        if (decisive) {
          const winner = isSuccess ? this.actors[0] : this.contestants[0];
          const name = this.rollOptions.kgFlash.contestantNames?.[isSuccess ? 0 : 1] ?? winner?.name;
          title.textContent = `${name} wins!`;
          const portrait = cards.find(card => card.dataset.uuid === winner?.uuid)?.querySelector("img");
          if (portrait) {
            const reveal = portrait.cloneNode(false);
            reveal.className = "kg-epic-winner-portrait";
            reveal.alt = "";
            title.before(reveal);
            reveal.animate([{ opacity: 0 }, { opacity: 1 }], {
              duration: Math.min(240, remaining / 3), fill: "both", easing: "ease-out"
            });
          }
        } else {
          title.textContent = "Tie!";
        }
      } else {
        title.textContent = game.i18n.localize(`${EPIC}.${isSuccess ? "success" : "failure"}`) + "!";
      }
      title.classList.remove("er5e-hidden");
      title.animate([{ opacity: 0 }, { opacity: 1 }], { duration: Math.min(150, remaining / 3), fill: "forwards" });
    } else {
      await removeCards;
    }
    const fadeDuration = Math.min(500, remaining);
    const hold = remaining - fadeDuration;
    if (hold > 0) await this.constructor.wait(hold);
    if (!html.isConnected) return;
    await html.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fadeDuration, fill: "forwards" }).finished.catch(() => {});
    await this.close();
  };

  proto.close = function (...args) {
    void stopIntro(this);
    outcomeTracks.delete(this);
    return close.apply(this, args);
  };
}

function refreshLeader(app) {
  const leader = app.rollOptions.kgFlash?.leader;
  if (!leader) return;
  const waiting = !Object.hasOwn(app._results, leader);
  for (const card of app.element.querySelectorAll(".actor-card[data-uuid]")) {
    const isLeader = card.dataset.uuid === leader;
    card.classList.toggle("kg-epic-leader", isLeader);
    card.classList.toggle("kg-epic-waiting", waiting && !isLeader);
    card.inert = waiting && !isLeader;
    if (isLeader && !card.querySelector(".kg-epic-leader-label")) {
      const label = document.createElement("span");
      label.className = "kg-epic-leader-label";
      label.textContent = "Leader";
      card.append(label);
    }
  }
}

async function postResult(entries, options, results) {
  const rows = await Promise.all(entries.map(async entry => {
    const result = results.find(result => result.actor?.uuid === entry.actor.uuid);
    if (!result?.roll) throw new Error(`Epic returned no roll for ${entry.name}.`);
    const roll = Roll.fromData(result.roll);
    const total = roll.total;
    return {
      actorId: entry.actor.id, actorUuid: entry.actor.uuid, actorName: entry.name, actorImg: entry.actor.img,
      uniqueId: entry.tokenId ?? entry.actor.id, tokenId: entry.tokenId, rolled: true, total,
      rollType: entry.type, rollKey: entry.key, rollTypeFlavor: epic().EpicRoll.getRollLabel(epicType(entry)),
      roll: roll.toJSON(), rollBreakdown: await roll.render(), rollMode: publicRoll(),
      success: options.dc != null && total >= options.dc, failure: options.dc != null && total < options.dc
    };
  }));
  const data = {
    results: rows, allRolled: true, isContestedRoll: Boolean(options.contested),
    groupRollId: foundry.utils.randomID(), rollType: options.rollType, rollKey: options.rollKey,
    supportsDC: !options.contested, showDC: options.dc != null, dc: options.dc,
    showDCToPlayers: flashSetting("show-group-dc-to-players"), showResultToPlayers: options.showResult,
    showGroupCalculation: options.showGroupCalculation,
    flavor: options.flavor || rows[0].rollTypeFlavor,
    actorEntries: rows.map(({ actorId, tokenId, uniqueId }) => ({ actorId, tokenId, uniqueId }))
  };
  if (options.contested) {
    const [winner, loser] = [...rows].sort((a, b) => b.total - a.total);
    const isTie = winner.total === loser.total;
    winner.isWinner = loser.isLoser = !isTie;
    data.contestedResult = {
      complete: true, isTie, winnerId: winner.uniqueId, loserId: loser.uniqueId,
      winnerName: winner.actorName, winnerTotal: winner.total, loserTotal: loser.total
    };
  } else if (options.dc != null) {
    const totals = Object.fromEntries(rows.map(row => [row.actorUuid, row.total]));
    const result = calculate(options, totals, entries.map(entry => entry.actor));
    if (result) {
      data.groupResult = { ...result, complete: true };
      data.groupSummary = result.details?.summary;
    }
  }
  const id = foundry.utils.randomID();
  data.messageId = id;
  const template = options.contested ? "contested" : "group";
  const content = await foundry.applications.handlebars.renderTemplate(
    `modules/${FLASH}/templates/chat-msg-${template}-roll.hbs`, data);
  await ChatMessage.create({
    _id: id, content,
    speaker: { alias: game.i18n.localize(options.contested ? "FLASH_ROLLS.chat.contestedRoll" : "FLASH_ROLLS.chat.groupRoll") },
    flags: {
      [FLASH]: { isGroupRoll: true, isContestedRoll: data.isContestedRoll, groupRollId: data.groupRollId, rollData: data },
      rsr5e: { processed: true, quickRoll: false }
    }
  }, { keepId: true });
}
