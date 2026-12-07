import { findType } from "./project.js";

export class GameRuntime {
  constructor(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.hud = hud;
    this.running = false;
    this.raf = 0;
    this.keys = new Set();
    this.message = "";
    this.messageTimer = 0;
    this.won = false;
    this.score = 0;
    this.entities = [];
    this.project = null;
    this.layout = null;
    this.events = [];
    this.last = 0;
    this.startFired = false;

    this.onKeyDown = (e) => {
      this.keys.add(e.code);
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
    };
    this.onKeyUp = (e) => this.keys.delete(e.code);
  }

  start(project, layoutId) {
    this.stop();
    this.project = project;
    this.layout = project.layouts.find((l) => l.id === layoutId) || project.layouts[0];
    this.events = project.events || [];
    this.score = 0;
    this.won = false;
    this.message = "";
    this.messageTimer = 0;
    this.startFired = false;
    this.entities = this.layout.instances.map((inst) => {
      const type = findType(project, inst.typeId);
      return {
        id: inst.id,
        typeId: inst.typeId,
        role: type?.role || "sprite",
        color: type?.color || "#fff",
        name: type?.name || "obj",
        x: inst.x,
        y: inst.y,
        w: inst.width,
        h: inst.height,
        vx: 0,
        vy: 0,
        onGround: false,
        dead: false,
      };
    });

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.033, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    this.updateHud();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
  }

  updateHud() {
    if (this.hud.score) this.hud.score.textContent = String(this.score);
    if (this.hud.message) {
      if (this.message) {
        this.hud.message.textContent = this.message;
        this.hud.message.classList.remove("hidden");
      } else {
        this.hud.message.classList.add("hidden");
      }
    }
  }

  overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  runEvents(phase, extra = {}) {
    for (const ev of this.events) {
      const c = ev.condition;
      let ok = false;
      if (phase === "start" && c.type === "on_start") ok = true;
      if (phase === "tick" && c.type === "every_tick") ok = true;
      if (phase === "tick" && c.type === "key_down" && this.keys.has(c.key || "Space")) ok = true;
      if (phase === "tick" && c.type === "score_gte" && this.score >= Number(c.score || 0)) ok = true;
      if (phase === "collision" && c.type === "collision") {
        if (extra.typeA === c.typeA && extra.typeB === c.typeB) ok = true;
        if (extra.typeA === c.typeB && extra.typeB === c.typeA) ok = true;
      }
      if (!ok) continue;
      this.applyAction(ev.action, extra);
    }
  }

  applyAction(action, extra = {}) {
    if (!action) return;
    switch (action.type) {
      case "add_score":
        this.score += Number(action.points || 1);
        this.updateHud();
        break;
      case "destroy_other":
        if (extra.other) extra.other.dead = true;
        break;
      case "set_text":
        if (this.won) break;
        this.message = action.text || "";
        this.messageTimer = 2.2;
        this.updateHud();
        break;
      case "restart":
        this.start(this.project, this.layout.id);
        break;
      case "win":
        this.won = true;
        this.message = action.text || "Победа!";
        this.messageTimer = 999;
        this.updateHud();
        break;
      case "set_vel_x": {
        const player = this.entities.find((e) => e.role === "player" && !e.dead);
        if (player) player.vx = Number(action.value || 0);
        break;
      }
      case "set_vel_y": {
        const player = this.entities.find((e) => e.role === "player" && !e.dead);
        if (player) player.vy = Number(action.value || 0);
        break;
      }
      default:
        break;
    }
  }

  update(dt) {
    if (!this.startFired) {
      this.startFired = true;
      this.runEvents("start");
    }
    if (this.won) return;

    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0 && !this.won) {
        this.message = "";
        this.updateHud();
      }
    }

    const solids = this.entities.filter((e) => !e.dead && findType(this.project, e.typeId)?.solid);
    const players = this.entities.filter((e) => e.role === "player" && !e.dead);

    for (const p of players) {
      const speed = 220;
      p.vx = 0;
      if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) p.vx = -speed;
      if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) p.vx = speed;
      p.vy += 1400 * dt;
      if ((this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.keys.has("Space")) && p.onGround) {
        p.vy = -520;
        p.onGround = false;
      }

      p.x += p.vx * dt;
      p.onGround = false;
      for (const s of solids) {
        if (!this.overlaps(p, s)) continue;
        if (p.vx > 0) p.x = s.x - p.w;
        else if (p.vx < 0) p.x = s.x + s.w;
      }

      p.y += p.vy * dt;
      for (const s of solids) {
        if (!this.overlaps(p, s)) continue;
        if (p.vy > 0) {
          p.y = s.y - p.h;
          p.vy = 0;
          p.onGround = true;
        } else if (p.vy < 0) {
          p.y = s.y + s.h;
          p.vy = 0;
        }
      }

      p.x = Math.max(0, Math.min(this.layout.width - p.w, p.x));
      if (p.y > this.layout.height + 80) {
        this.start(this.project, this.layout.id);
        return;
      }
    }

    // enemy simple patrol
    for (const e of this.entities.filter((x) => x.role === "enemy" && !x.dead)) {
      if (!e._dir) e._dir = 1;
      e.x += e._dir * 60 * dt;
      if (e.x < 20 || e.x + e.w > this.layout.width - 20) e._dir *= -1;
    }

    // collisions for events / hurt
    for (const p of players) {
      for (const other of this.entities) {
        if (other.dead || other === p) continue;
        if (!this.overlaps(p, other)) continue;
        if (other.role === "enemy") {
          this.start(this.project, this.layout.id);
          return;
        }
        this.runEvents("collision", {
          typeA: p.typeId,
          typeB: other.typeId,
          self: p,
          other,
        });
      }
    }

    this.entities = this.entities.filter((e) => !e.dead);
    if (!this.won) this.runEvents("tick");
  }

  draw() {
    const ctx = this.ctx;
    const layout = this.layout;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = layout.background || "#143047";
    ctx.fillRect(0, 0, layout.width, layout.height);

    // soft vignette atmosphere
    const g = ctx.createRadialGradient(layout.width * 0.5, layout.height * 0.2, 40, layout.width * 0.5, layout.height * 0.5, layout.width * 0.7);
    g.addColorStop(0, "rgba(124,255,178,0.05)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, layout.width, layout.height);

    for (const e of this.entities) {
      ctx.fillStyle = e.color;
      roundRect(ctx, e.x, e.y, e.w, e.h, 8);
      ctx.fill();
      if (e.role === "player") {
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ctx.fillRect(e.x + 8, e.y + 10, 8, 8);
        ctx.fillRect(e.x + e.w - 16, e.y + 10, 8, 8);
      }
      if (e.role === "collect") {
        ctx.beginPath();
        ctx.fillStyle = "rgba(255,255,255,0.4)";
        ctx.arc(e.x + e.w / 2, e.y + e.h / 2, Math.min(e.w, e.h) / 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
