const TOOL = "kg-qol-freeform-stair";
const LABEL = "Freeform Stair";
const HELP = "Drag around the stair outline and release to close it. Uses the map's stair artwork.";
const MODULE_PATH = "modules/baileywiki-better-levels/scripts/";

async function loadBetterLevels() {
  const load = (file) => import(foundry.utils.getRoute(`${MODULE_PATH}${file}.mjs`));
  const [modes, prefs, model, stairs] = await Promise.all([
    load("create-modes"), load("helper-create-prefs"), load("levels-model"), load("configure-on-drop")
  ]);
  return { ...modes, ...prefs, ...model, ...stairs };
}

function canDrawFreeform() {
  return game.user?.isGM && canvas?.grid?.isGridless && !canvas.regions?.templateMode;
}

export function registerFreeformStairs(load = loadBetterLevels) {
  const layer = foundry.canvas?.layers?.RegionLayer?.prototype;
  if (!layer) return;
  let ready = false;
  let betterLevels;
  let placing = false;
  const drafts = new WeakMap();
  const isActive = () => game.activeTool === TOOL && canDrawFreeform();
  const destinationFor = (scene, level) => betterLevels.resolveStairDestinationLevel(
    level, betterLevels.getLevels(scene), betterLevels.levelAbove, scene
  );

  async function prepareTool() {
    ready = false;
    try {
      betterLevels ??= await load();
      if (!isActive()) return;
      await betterLevels.cancelCreateMode({ silent: true });
      if (!isActive()) return;
      canvas.regions.releaseAll();
      ready = true;
      ui.notifications.info(HELP);
    } catch (error) {
      console.error("kg-qol | Could not arm Freeform Stair", error);
      ui.notifications.error("Freeform Stair could not start.");
    }
  }

  Hooks.on("getSceneControlButtons", (controls) => {
    const tools = controls.regions?.tools;
    if (!tools?.polygon || !canDrawFreeform()) return;
    tools[TOOL] = {
      ...tools.polygon, name: TOOL, title: LABEL, icon: "fa-solid fa-draw-polygon",
      order: tools.polygon.order + 0.1, toolclip: undefined,
      onChange: (_event, active) => { if (active) return prepareTool(); }
    };
  });

  Hooks.on("renderBetterLevelsPanel", (_app, html) => {
    const drawButton = html.querySelector('[data-action="drawTool"][data-draw="stair"]');
    if (!drawButton || !canDrawFreeform() || html.querySelector(`[data-tool="${TOOL}"]`)) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "bl-draw-btn";
    button.dataset.tool = TOOL;
    button.dataset.tooltip = HELP;
    button.textContent = `Draw ${LABEL}`;
    button.addEventListener("click", async () => {
      if (!canDrawFreeform()) return;
      if (isActive()) await prepareTool();
      else await ui.controls.activate({ control: "regions", tool: TOOL });
    });
    drawButton.after(button);
  });

  const canStart = layer._canDragLeftStart;
  layer._canDragLeftStart = function (user, event) {
    if (game.activeTool !== TOOL) return canStart.call(this, user, event);
    if (!isActive() || !ready || placing || betterLevels.activeCreateMode()) return false;
    if (this.placeables.some((region) => region.sheet.rendered)) {
      ui.notifications.warn("Close the open Region configuration before drawing a freeform stair.");
      return false;
    }
    if (!destinationFor(canvas.scene, canvas.level)) {
      ui.notifications.warn("Draw the stair from a level below its destination.");
      return false;
    }
    this.releaseAll();
    return canStart.call(this, user, event);
  };

  const previewData = layer._createDragPreviewData;
  layer._createDragPreviewData = function (event) {
    if (!isActive()) return previewData.call(this, event);
    // The mouse manager attaches interactionData after checking drag permissions.
    const { scene, level } = canvas;
    const destination = destinationFor(scene, level);
    drafts.set(event.interactionData, { scene, level, destination });
    return betterLevels.stairConfig(level, destination);
  };

  const shapeData = layer._createDragShapeData;
  layer._createDragShapeData = function (event) {
    const shape = shapeData.call(this, event);
    if (!isActive() || !drafts.has(event.interactionData)) return shape;
    event.interactionData.freehand = true;
    event.interactionData.freehandSampleRate = 0;
    return { ...shape, hole: false };
  };

  const commit = layer._commitDragLeftDrop;
  layer._commitDragLeftDrop = async function (event) {
    const interaction = event.interactionData;
    const draft = drafts.get(interaction);
    if (!draft) return commit.call(this, event);
    drafts.delete(interaction);
    const { preview } = interaction;
    if (!isActive() || canvas.scene !== draft.scene || canvas.level !== draft.level || !preview || preview._destroyed) return;
    interaction.clearPreviewContainer = false;
    placing = true;
    try {
      const cfg = betterLevels.stairConfig(draft.level, draft.destination);
      const shapes = preview.document.toObject().shapes;
      const regions = await draft.scene.createEmbeddedDocuments("Region", [{
        ...cfg, shapes, behaviors: [{
          _id: foundry.utils.randomID(), name: "Change Level", type: "changeLevel", system: { movementActions: [] }
        }]
      }], { skipEntityDefaults: true, baileywikiOwnedRegion: true, bwmapSkipAutoArm: true });
      if (!regions.length) throw new Error("Foundry did not create the Region");
      await betterLevels.resetStairPlacementDestination().catch((error) => {
        console.warn("kg-qol | Could not reset Better Levels' destination preference", error);
      });
    } catch (error) {
      console.error("kg-qol | Freeform Stair placement failed", error);
      ui.notifications.error("Could not create the freeform stair.");
    } finally {
      placing = false;
      this.clearPreviewContainer();
    }
  };
}
