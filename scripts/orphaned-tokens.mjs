const normalizeName = (name) => name.trim().toLowerCase();

function isOrphan(token) {
  return Boolean(token?.actorId && !game.actors.has(token.actorId));
}

async function assignActor(scene, tokenId, missingActorId, actorId) {
  const token = scene.tokens.get(tokenId);
  const actor = game.actors.get(actorId);
  if (!isOrphan(token) || token.actorId !== missingActorId) return null;
  if (!actor) throw new Error("The replacement Actor is no longer in the sidebar.");

  // Keep the existing token ID, link mode, and ActorDelta.
  await token.update({ actorId: actor.id });
  const updated = scene.tokens.get(tokenId);
  if (updated?.actorId !== actor.id) throw new Error("Foundry did not save the Actor assignment.");
  if (!updated.actor) throw new Error("The Actor assignment was saved, but the token Actor did not resolve.");
  return `${updated.name} -> ${actor.name}`;
}

async function repairScene(scene, isCurrent) {
  const orphans = [...scene.tokens].filter(isOrphan);
  if (!orphans.length) return;

  const byName = new Map();
  for (const actor of game.actors) {
    const name = normalizeName(actor.name);
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(actor);
  }

  const repaired = [];
  const unresolved = [];
  for (const token of orphans) {
    if (!isCurrent()) return;
    const matches = byName.get(normalizeName(token.name)) ?? [];
    const row = {
      token,
      missingActorId: token.actorId,
      matches,
      reason: matches.length ? "Multiple name matches" : "No name match"
    };
    if (matches.length === 1) {
      try {
        const result = await assignActor(scene, token.id, token.actorId, matches[0].id);
        if (result) repaired.push(result);
        continue;
      } catch (error) {
        row.reason = error.message;
      }
    }
    unresolved.push(row);
  }

  if (repaired.length) {
    ui.notifications.info(`KG QoL | ${scene.name}: reassigned ${repaired.join(", ")}.`);
  }
  if (unresolved.length && isCurrent()) openPicker(scene, unresolved, isCurrent);
}

function openPicker(scene, rows, isCurrent) {
  const actors = [...game.actors].sort((a, b) => a.name.localeCompare(b.name));
  const content = document.createElement("div");
  const list = document.createElement("div");
  list.style.cssText = "max-height: 50vh; overflow: auto";
  content.append(list);

  for (const { token, matches, reason } of rows) {
    const row = document.createElement("div");
    row.className = "form-group";
    const label = document.createElement("label");
    label.textContent = `${token.name} (${token.id})`;
    const select = document.createElement("select");
    select.name = token.id;
    select.style.width = "100%";
    select.setAttribute("aria-label", `Replacement Actor for ${token.name} (${token.id})`);
    select.add(new Option("Leave unresolved", ""));
    for (const actor of actors) {
      const match = matches.some(candidate => candidate.id === actor.id);
      const folder = actor.folder ? ` / ${actor.folder.name}` : "";
      select.add(new Option(`${actor.name}${folder} (${actor.id})${match ? " [name match]" : ""}`, actor.id));
    }
    const status = document.createElement("p");
    status.className = "hint";
    status.textContent = reason;
    row.append(label, select, status);
    list.append(row);
  }

  const dialog = new foundry.applications.api.DialogV2({
    window: { title: `Orphaned tokens | ${scene.name}` },
    position: { width: 600 },
    content,
    form: { closeOnSubmit: false },
    buttons: [
      {
        action: "assign",
        label: "Assign selected Actors",
        callback: async (_event, button) => {
          for (const { token, missingActorId } of rows) {
            if (!isCurrent()) break;
            const select = button.form.elements.namedItem(token.id);
            if (!select.value || select.disabled) continue;
            const status = select.parentElement.querySelector(".hint");
            try {
              const result = await assignActor(scene, token.id, missingActorId, select.value);
              status.textContent = result ? `Assigned: ${result}` : "This token is no longer orphaned.";
              select.disabled = true;
            } catch (error) {
              status.textContent = error.message;
            }
          }
        }
      },
      { action: "close", label: "Close", callback: () => dialog.close() }
    ]
  });
  picker = dialog;
  void dialog.render({ force: true });
}

let openedSceneId;
let sceneVisit = 0;
let picker;

Hooks.on("canvasReady", () => {
  const scene = canvas.scene;
  if (!game.user.isGM || !scene || scene.id === openedSceneId) return;
  openedSceneId = scene.id;
  const visit = ++sceneVisit;
  void picker?.close();
  picker = undefined;
  const isCurrent = () => visit === sceneVisit && canvas.scene?.id === scene.id;
  void repairScene(scene, isCurrent).catch(error => {
    console.error("KG QoL | Orphaned token repair failed", error);
    ui.notifications.error(`KG QoL | Could not check orphaned tokens on ${scene.name}: ${error.message}`);
  });
});
