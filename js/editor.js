import { findType } from "./project.js";

export class LayoutEditor {
  constructor(canvas, getState, onChange) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.getState = getState;
    this.onChange = onChange;
    this.drag = null;
    this.hoverId = null;
    this.raf = 0;

    canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    canvas.addEventListener("pointermove", (e) => this.onPointerMove(e));
    window.addEventListener("pointerup", () => this.onPointerUp());
    canvas.addEventListener("dragover", (e) => e.preventDefault());
    canvas.addEventListener("drop", (e) => this.onDrop(e));
  }

  start() {
    const loop = () => {
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  localPoint(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  hitTest(x, y) {
    const { project, layoutId } = this.getState();
    const layout = project.layouts.find((l) => l.id === layoutId);
    if (!layout) return null;
    for (let i = layout.instances.length - 1; i >= 0; i -= 1) {
      const inst = layout.instances[i];
      if (
        x >= inst.x &&
        y >= inst.y &&
        x <= inst.x + inst.width &&
        y <= inst.y + inst.height
      ) {
        return inst;
      }
    }
    return null;
  }

  onPointerDown(e) {
    const p = this.localPoint(e);
    const inst = this.hitTest(p.x, p.y);
    const { snap } = this.getState();
    if (!inst) {
      this.onChange({ selectedId: null });
      return;
    }
    this.drag = {
      id: inst.id,
      ox: p.x - inst.x,
      oy: p.y - inst.y,
      snap,
    };
    this.canvas.setPointerCapture(e.pointerId);
    this.onChange({ selectedId: inst.id });
  }

  onPointerMove(e) {
    const p = this.localPoint(e);
    const posEl = document.getElementById("cursor-pos");
    if (posEl) posEl.textContent = `${Math.round(p.x)}, ${Math.round(p.y)}`;

    const hover = this.hitTest(p.x, p.y);
    this.hoverId = hover?.id || null;

    if (!this.drag) return;
    const { project, layoutId, snap } = this.getState();
    const layout = project.layouts.find((l) => l.id === layoutId);
    const inst = layout.instances.find((i) => i.id === this.drag.id);
    if (!inst) return;

    let x = p.x - this.drag.ox;
    let y = p.y - this.drag.oy;
    if (snap) {
      x = Math.round(x / 8) * 8;
      y = Math.round(y / 8) * 8;
    }
    inst.x = Math.max(0, Math.min(layout.width - inst.width, x));
    inst.y = Math.max(0, Math.min(layout.height - inst.height, y));
    this.onChange({ dirty: true });
  }

  onPointerUp() {
    this.drag = null;
  }

  onDrop(e) {
    e.preventDefault();
    const typeId = e.dataTransfer.getData("text/type-id");
    if (!typeId) return;
    const { project, layoutId, snap } = this.getState();
    const layout = project.layouts.find((l) => l.id === layoutId);
    const type = findType(project, typeId);
    if (!layout || !type) return;
    const p = this.localPoint(e);
    let x = p.x - type.width / 2;
    let y = p.y - type.height / 2;
    if (snap) {
      x = Math.round(x / 8) * 8;
      y = Math.round(y / 8) * 8;
    }
    layout.instances.push({
      id: `inst_${Math.random().toString(36).slice(2, 9)}`,
      typeId: type.id,
      x,
      y,
      width: type.width,
      height: type.height,
    });
    this.onChange({ dirty: true, selectedId: layout.instances.at(-1).id });
  }

  draw() {
    const { project, layoutId, selectedId, snap } = this.getState();
    const layout = project.layouts.find((l) => l.id === layoutId);
    const ctx = this.ctx;
    if (!layout) return;

    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = layout.background || "#143047";
    ctx.fillRect(0, 0, layout.width, layout.height);

    if (snap) {
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= layout.width; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, layout.height);
        ctx.stroke();
      }
      for (let y = 0; y <= layout.height; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(layout.width, y + 0.5);
        ctx.stroke();
      }
    }

    for (const inst of layout.instances) {
      const type = findType(project, inst.typeId);
      if (!type) continue;
      const selected = inst.id === selectedId;
      const hovered = inst.id === this.hoverId;

      ctx.fillStyle = type.color;
      roundRect(ctx, inst.x, inst.y, inst.width, inst.height, 8);
      ctx.fill();

      if (type.role === "player") {
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.fillRect(inst.x + 8, inst.y + 10, 8, 8);
        ctx.fillRect(inst.x + inst.width - 16, inst.y + 10, 8, 8);
      }
      if (type.role === "collect") {
        ctx.beginPath();
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.arc(inst.x + inst.width / 2, inst.y + inst.height / 2, Math.min(inst.width, inst.height) / 4, 0, Math.PI * 2);
        ctx.fill();
      }

      if (selected || hovered) {
        ctx.strokeStyle = selected ? "#7CFFB2" : "rgba(255,255,255,0.45)";
        ctx.lineWidth = selected ? 2.5 : 1.5;
        ctx.strokeRect(inst.x - 2, inst.y - 2, inst.width + 4, inst.height + 4);
      }

      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.font = "600 11px Manrope, sans-serif";
      ctx.fillText(type.name, inst.x + 4, inst.y - 6);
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
