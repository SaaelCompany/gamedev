const ROLE_LABELS = {
  player: "Игрок",
  solid: "Твёрдый",
  enemy: "Враг",
  collect: "Предмет",
  goal: "Цель",
  sprite: "Спрайт",
};

const ROLE_DEFAULTS = {
  player: { color: "#7CFFB2", width: 36, height: 48, solid: false },
  solid: { color: "#5B7C99", width: 64, height: 24, solid: true },
  enemy: { color: "#FF6B6B", width: 36, height: 36, solid: false },
  collect: { color: "#FFB347", width: 24, height: 24, solid: false },
  goal: { color: "#7EC8FF", width: 40, height: 40, solid: false },
  sprite: { color: "#C3A6FF", width: 40, height: 40, solid: false },
};

function uid(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function createDefaultProject(name = "Первая игра") {
  const player = {
    id: uid("type"),
    name: "Игрок",
    role: "player",
    ...ROLE_DEFAULTS.player,
  };
  const ground = {
    id: uid("type"),
    name: "Земля",
    role: "solid",
    ...ROLE_DEFAULTS.solid,
    width: 120,
    height: 28,
  };
  const coin = {
    id: uid("type"),
    name: "Монета",
    role: "collect",
    ...ROLE_DEFAULTS.collect,
  };
  const flag = {
    id: uid("type"),
    name: "Финиш",
    role: "goal",
    ...ROLE_DEFAULTS.goal,
  };

  return {
    version: 1,
    name,
    layouts: [
      {
        id: uid("layout"),
        name: "Уровень 1",
        width: 960,
        height: 540,
        background: "#143047",
        instances: [
          { id: uid("inst"), typeId: player.id, x: 80, y: 380, width: 36, height: 48 },
          { id: uid("inst"), typeId: ground.id, x: 80, y: 480, width: 200, height: 28 },
          { id: uid("inst"), typeId: ground.id, x: 320, y: 430, width: 160, height: 28 },
          { id: uid("inst"), typeId: ground.id, x: 560, y: 370, width: 160, height: 28 },
          { id: uid("inst"), typeId: ground.id, x: 780, y: 480, width: 220, height: 28 },
          { id: uid("inst"), typeId: coin.id, x: 360, y: 380, width: 24, height: 24 },
          { id: uid("inst"), typeId: coin.id, x: 600, y: 320, width: 24, height: 24 },
          { id: uid("inst"), typeId: flag.id, x: 860, y: 420, width: 40, height: 40 },
        ],
      },
    ],
    objectTypes: [player, ground, coin, flag],
    events: [
      {
        id: uid("ev"),
        condition: { type: "collision", typeA: player.id, typeB: coin.id },
        action: { type: "add_score", points: 1 },
      },
      {
        id: uid("ev"),
        condition: { type: "collision", typeA: player.id, typeB: coin.id },
        action: { type: "destroy_other" },
      },
      {
        id: uid("ev"),
        condition: { type: "collision", typeA: player.id, typeB: flag.id },
        action: { type: "win" },
      },
      {
        id: uid("ev"),
        condition: { type: "score_gte", score: 2 },
        action: { type: "set_text", text: "Почти у финиша!" },
      },
    ],
  };
}

function cloneProject(project) {
  return JSON.parse(JSON.stringify(project));
}

function findType(project, typeId) {
  return project.objectTypes.find((t) => t.id === typeId);
}

function findLayout(project, layoutId) {
  return project.layouts.find((l) => l.id === layoutId);
}

export {
  ROLE_LABELS,
  ROLE_DEFAULTS,
  uid,
  createDefaultProject,
  cloneProject,
  findType,
  findLayout,
};
