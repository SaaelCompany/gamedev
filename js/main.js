import {
  ROLE_LABELS,
  ROLE_DEFAULTS,
  uid,
  createDefaultProject,
  cloneProject,
  findType,
} from "./project.js";
import { LayoutEditor } from "./editor.js";
import { GameRuntime } from "./runtime.js";
import { exportStandaloneHtml } from "./export.js";

const STORAGE_KEY = "kinetic.project.v1";

const state = {
  project: null,
  layoutId: null,
  selectedId: null,
  selectedTypeId: null,
  view: "layout",
  snap: true,
};

const els = {
  app: document.getElementById("app"),
  boot: document.getElementById("boot"),
  projectName: document.getElementById("project-name"),
  objectTypes: document.getElementById("object-types"),
  layoutSelect: document.getElementById("layout-select"),
  propsBody: document.getElementById("props-body"),
  eventList: document.getElementById("event-list"),
  fileInput: document.getElementById("file-input"),
  snapGrid: document.getElementById("snap-grid"),
  typeDialog: document.getElementById("type-dialog"),
  typeForm: document.getElementById("type-form"),
  eventDialog: document.getElementById("event-dialog"),
  eventForm: document.getElementById("event-form"),
};

const editor = new LayoutEditor(
  document.getElementById("editor-canvas"),
  () => ({
    project: state.project,
    layoutId: state.layoutId,
    selectedId: state.selectedId,
    snap: state.snap,
  }),
  (patch) => {
    if ("selectedId" in patch) state.selectedId = patch.selectedId;
    persistSoft();
    renderProps();
  }
);

const runtime = new GameRuntime(document.getElementById("play-canvas"), {
  score: document.getElementById("hud-score"),
  message: document.getElementById("play-message"),
});

function currentLayout() {
  return state.project.layouts.find((l) => l.id === state.layoutId);
}

function persistSoft() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.project));
  } catch {
    /* ignore quota */
  }
}

function setProject(project) {
  state.project = project;
  state.layoutId = project.layouts[0]?.id || null;
  state.selectedId = null;
  state.selectedTypeId = null;
  els.projectName.textContent = project.name;
  renderAll();
  persistSoft();
}

function renderAll() {
  renderTypes();
  renderLayouts();
  renderProps();
  renderEvents();
}

function renderTypes() {
  els.objectTypes.innerHTML = "";
  for (const type of state.project.objectTypes) {
    const card = document.createElement("div");
    card.className = `type-card${state.selectedTypeId === type.id ? " selected" : ""}`;
    card.draggable = true;
    card.innerHTML = `
      <div class="swatch" style="background:${type.color}"></div>
      <div>
        <strong>${escapeHtml(type.name)}</strong>
        <span>${ROLE_LABELS[type.role] || type.role}</span>
      </div>
      <button class="mini" type="button">На сцену</button>
    `;
    card.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/type-id", type.id);
      e.dataTransfer.effectAllowed = "copy";
    });
    card.addEventListener("click", (e) => {
      if (e.target.closest(".mini")) {
        addInstance(type.id);
        return;
      }
      state.selectedTypeId = type.id;
      state.selectedId = null;
      renderTypes();
      renderProps();
    });
    els.objectTypes.appendChild(card);
  }
}

function addInstance(typeId) {
  const layout = currentLayout();
  const type = findType(state.project, typeId);
  if (!layout || !type) return;
  const inst = {
    id: uid("inst"),
    typeId,
    x: 80 + layout.instances.length * 12,
    y: 120 + layout.instances.length * 8,
    width: type.width,
    height: type.height,
  };
  layout.instances.push(inst);
  state.selectedId = inst.id;
  persistSoft();
  renderProps();
}

function renderLayouts() {
  els.layoutSelect.innerHTML = state.project.layouts
    .map((l) => `<option value="${l.id}" ${l.id === state.layoutId ? "selected" : ""}>${escapeHtml(l.name)}</option>`)
    .join("");
}

function renderProps() {
  const layout = currentLayout();
  const inst = layout?.instances.find((i) => i.id === state.selectedId);
  if (inst) {
    const type = findType(state.project, inst.typeId);
    els.propsBody.innerHTML = `
      <label>Экземпляр <input disabled value="${escapeHtml(type?.name || "")}" /></label>
      <div class="row">
        <label>X <input data-f="x" type="number" value="${Math.round(inst.x)}" /></label>
        <label>Y <input data-f="y" type="number" value="${Math.round(inst.y)}" /></label>
      </div>
      <div class="row">
        <label>Ширина <input data-f="width" type="number" min="8" value="${inst.width}" /></label>
        <label>Высота <input data-f="height" type="number" min="8" value="${inst.height}" /></label>
      </div>
      <button class="ghost danger" id="btn-del-inst" type="button">Удалить со сцены</button>
    `;
    els.propsBody.querySelectorAll("input[data-f]").forEach((input) => {
      input.addEventListener("change", () => {
        inst[input.dataset.f] = Number(input.value);
        persistSoft();
      });
    });
    els.propsBody.querySelector("#btn-del-inst").addEventListener("click", () => {
      layout.instances = layout.instances.filter((i) => i.id !== inst.id);
      state.selectedId = null;
      persistSoft();
      renderProps();
    });
    return;
  }

  const type = state.project.objectTypes.find((t) => t.id === state.selectedTypeId);
  if (type) {
    els.propsBody.innerHTML = `
      <label>Имя <input data-f="name" value="${escapeHtml(type.name)}" /></label>
      <label>Роль
        <select data-f="role">
          ${Object.entries(ROLE_LABELS).map(([k, v]) => `<option value="${k}" ${type.role === k ? "selected" : ""}>${v}</option>`).join("")}
        </select>
      </label>
      <label>Цвет <input data-f="color" type="color" value="${type.color}" /></label>
      <div class="row">
        <label>Ширина <input data-f="width" type="number" min="8" value="${type.width}" /></label>
        <label>Высота <input data-f="height" type="number" min="8" value="${type.height}" /></label>
      </div>
      <label class="check"><input data-f="solid" type="checkbox" ${type.solid ? "checked" : ""} /> Твёрдый коллайдер</label>
      <button class="ghost danger" id="btn-del-type" type="button">Удалить тип</button>
    `;
    els.propsBody.querySelectorAll("[data-f]").forEach((input) => {
      input.addEventListener("change", () => {
        const key = input.dataset.f;
        type[key] = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) : input.value;
        if (key === "role") {
          const defaults = ROLE_DEFAULTS[type.role];
          if (defaults) Object.assign(type, { color: defaults.color, solid: defaults.solid });
        }
        renderTypes();
        persistSoft();
        renderProps();
      });
    });
    els.propsBody.querySelector("#btn-del-type").addEventListener("click", () => {
      if (state.project.objectTypes.length <= 1) return;
      state.project.objectTypes = state.project.objectTypes.filter((t) => t.id !== type.id);
      for (const lay of state.project.layouts) {
        lay.instances = lay.instances.filter((i) => i.typeId !== type.id);
      }
      state.selectedTypeId = null;
      persistSoft();
      renderAll();
    });
    return;
  }

  els.propsBody.innerHTML = `<p class="empty">Выберите объект на сцене или тип слева</p>`;
}

function describeCondition(c) {
  switch (c.type) {
    case "on_start":
      return "При старте сцены";
    case "every_tick":
      return "Каждый кадр";
    case "key_down":
      return `Клавиша «${c.key || "Space"}»`;
    case "collision": {
      const a = findType(state.project, c.typeA)?.name || "?";
      const b = findType(state.project, c.typeB)?.name || "?";
      return `Столкновение: ${a} × ${b}`;
    }
    case "score_gte":
      return `Очки ≥ ${c.score ?? 0}`;
    default:
      return c.type;
  }
}

function describeAction(a) {
  switch (a.type) {
    case "set_text":
      return `Сообщение: «${a.text || ""}»`;
    case "add_score":
      return `Добавить очки (${a.points ?? 1})`;
    case "destroy_other":
      return "Уничтожить второй объект";
    case "restart":
      return "Перезапустить сцену";
    case "win":
      return "Победа";
    case "set_vel_x":
      return `Скорость X игрока = ${a.value ?? 0}`;
    case "set_vel_y":
      return `Скорость Y игрока = ${a.value ?? 0}`;
    default:
      return a.type;
  }
}

function renderEvents() {
  els.eventList.innerHTML = "";
  if (!state.project.events.length) {
    els.eventList.innerHTML = `<p class="empty">Пока нет событий. Добавьте правило вроде «если игрок коснулся монеты → +1 очко».</p>`;
    return;
  }
  for (const ev of state.project.events) {
    const card = document.createElement("article");
    card.className = "event-card";
    card.innerHTML = `
      <div>
        <div class="label">Если</div>
        <div class="cond">${escapeHtml(describeCondition(ev.condition))}</div>
        <div class="label" style="margin-top:.45rem">То</div>
        <div class="act">${escapeHtml(describeAction(ev.action))}</div>
      </div>
      <button class="ghost compact" type="button">Удалить</button>
    `;
    card.querySelector("button").addEventListener("click", () => {
      state.project.events = state.project.events.filter((e) => e.id !== ev.id);
      persistSoft();
      renderEvents();
    });
    els.eventList.appendChild(card);
  }
}

function setView(view) {
  state.view = view;
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.view === view);
  });
  document.querySelectorAll(".view").forEach((node) => {
    node.classList.toggle("active", node.id === `${view}-view`);
  });

  if (view === "play") {
    editor.stop();
    runtime.start(cloneProject(state.project), state.layoutId);
  } else {
    runtime.stop();
    editor.start();
  }
}

function download(filename, text, type = "application/json") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function syncEventDialogFields() {
  const cond = els.eventForm.condition.value;
  const act = els.eventForm.action.value;
  els.eventForm.querySelectorAll(".cond-extra").forEach((node) => {
    node.classList.toggle("show", node.dataset.for === cond);
  });
  els.eventForm.querySelectorAll(".act-extra").forEach((node) => {
    const list = (node.dataset.for || "").split(/\s+/);
    node.classList.toggle("show", list.includes(act));
  });
  const options = state.project.objectTypes
    .map((t) => `<option value="${t.id}">${escapeHtml(t.name)}</option>`)
    .join("");
  els.eventForm.typeA.innerHTML = options;
  els.eventForm.typeB.innerHTML = options;
}

function wireUi() {
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => setView(tab.dataset.view));
  });

  els.snapGrid.addEventListener("change", () => {
    state.snap = els.snapGrid.checked;
  });

  els.layoutSelect.addEventListener("change", () => {
    state.layoutId = els.layoutSelect.value;
    state.selectedId = null;
    renderProps();
    if (state.view === "play") runtime.start(cloneProject(state.project), state.layoutId);
  });

  document.getElementById("btn-add-layout").addEventListener("click", () => {
    const layout = {
      id: uid("layout"),
      name: `Уровень ${state.project.layouts.length + 1}`,
      width: 960,
      height: 540,
      background: "#143047",
      instances: [],
    };
    state.project.layouts.push(layout);
    state.layoutId = layout.id;
    persistSoft();
    renderLayouts();
  });

  document.getElementById("btn-add-type").addEventListener("click", () => {
    els.typeForm.reset();
    els.typeForm.color.value = "#7CFFB2";
    els.typeDialog.showModal();
  });

  els.typeForm.addEventListener("submit", (e) => {
    if (e.submitter?.value !== "ok") return;
    const data = new FormData(els.typeForm);
    const role = String(data.get("role"));
    const defaults = ROLE_DEFAULTS[role] || ROLE_DEFAULTS.sprite;
    const type = {
      id: uid("type"),
      name: String(data.get("name") || "Объект"),
      role,
      color: String(data.get("color") || defaults.color),
      width: defaults.width,
      height: defaults.height,
      solid: defaults.solid,
    };
    state.project.objectTypes.push(type);
    state.selectedTypeId = type.id;
    persistSoft();
    renderTypes();
    renderProps();
  });

  document.getElementById("btn-add-event").addEventListener("click", () => {
    els.eventForm.reset();
    els.eventForm.key.value = "Space";
    els.eventForm.points.value = "1";
    els.eventForm.value.value = "200";
    els.eventForm.text.value = "Привет!";
    syncEventDialogFields();
    els.eventDialog.showModal();
  });
  els.eventForm.condition.addEventListener("change", syncEventDialogFields);
  els.eventForm.action.addEventListener("change", syncEventDialogFields);
  els.eventForm.addEventListener("submit", (e) => {
    if (e.submitter?.value !== "ok") return;
    const data = new FormData(els.eventForm);
    const conditionType = String(data.get("condition"));
    const actionType = String(data.get("action"));
    const condition = { type: conditionType };
    if (conditionType === "key_down") condition.key = String(data.get("key") || "Space");
    if (conditionType === "collision") {
      condition.typeA = String(data.get("typeA"));
      condition.typeB = String(data.get("typeB"));
    }
    if (conditionType === "score_gte") condition.score = Number(data.get("score") || 0);
    const action = { type: actionType };
    if (actionType === "set_text") action.text = String(data.get("text") || "");
    if (actionType === "add_score") action.points = Number(data.get("points") || 1);
    if (actionType === "set_vel_x" || actionType === "set_vel_y") action.value = Number(data.get("value") || 0);
    state.project.events.push({ id: uid("ev"), condition, action });
    persistSoft();
    renderEvents();
  });

  document.getElementById("btn-new").addEventListener("click", () => {
    if (!confirm("Создать новый проект? Несохранённые правки в файле не пропадут, если вы их скачали.")) return;
    setProject(createDefaultProject());
    setView("layout");
  });

  document.getElementById("btn-save").addEventListener("click", () => {
    const name = prompt("Имя проекта", state.project.name) || state.project.name;
    state.project.name = name;
    els.projectName.textContent = name;
    persistSoft();
    download(`${slug(name)}.kinetic.json`, JSON.stringify(state.project, null, 2));
  });

  document.getElementById("btn-load").addEventListener("click", () => els.fileInput.click());
  els.fileInput.addEventListener("change", async () => {
    const file = els.fileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data?.layouts || !data?.objectTypes) throw new Error("Неверный формат");
      setProject(data);
      setView("layout");
    } catch {
      alert("Не удалось открыть проект");
    }
    els.fileInput.value = "";
  });

  document.getElementById("btn-export").addEventListener("click", () => {
    const html = exportStandaloneHtml(state.project);
    download(`${slug(state.project.name)}.html`, html, "text/html");
  });

  document.getElementById("btn-restart").addEventListener("click", () => {
    runtime.start(cloneProject(state.project), state.layoutId);
  });
}

function slug(name) {
  return String(name).toLowerCase().replace(/[^a-zа-я0-9]+/gi, "-").replace(/^-|-$/g, "") || "kinetic-game";
}

function boot() {
  wireUi();
  let project = createDefaultProject();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) project = JSON.parse(raw);
  } catch {
    /* keep default */
  }
  setProject(project);
  editor.start();
  setTimeout(() => {
    els.boot.classList.add("hidden");
    els.app.classList.remove("hidden");
    els.app.setAttribute("aria-hidden", "false");
  }, 450);
}

boot();
