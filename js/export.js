export function exportStandaloneHtml(project) {
  const payload = JSON.stringify(project);
  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(project.name)} — Кинетик</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; min-height:100vh; display:grid; place-items:center; font-family:Manrope,Segoe UI,sans-serif;
    background:radial-gradient(900px 500px at 20% 0%, rgba(124,255,178,.12), transparent 50%), #071018; color:#e7f0f5; }
  canvas { width:min(96vw,960px); height:auto; border-radius:16px; border:1px solid rgba(124,255,178,.25); background:#102031; box-shadow:0 20px 50px rgba(0,0,0,.4); }
  .wrap { position:relative; }
  .hud { position:absolute; top:12px; left:12px; background:rgba(7,16,24,.75); border:1px solid #243746; border-radius:999px; padding:.4rem .75rem; font-weight:700; }
  .msg { position:absolute; inset:0; display:none; place-items:center; background:rgba(5,12,18,.55); font-size:clamp(1.4rem,4vw,2.4rem); font-weight:800; text-align:center; padding:1rem; }
  .msg.show { display:grid; }
  h1 { font-size:1rem; letter-spacing:.04em; text-transform:uppercase; color:#8aa0ad; margin:0 0 .75rem; text-align:center; }
</style>
</head>
<body>
  <div>
    <h1>${escapeHtml(project.name)}</h1>
    <div class="wrap">
      <canvas id="c" width="960" height="540"></canvas>
      <div class="hud">Очки: <span id="score">0</span></div>
      <div class="msg" id="msg"></div>
    </div>
  </div>
<script>
const project = ${payload};
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const msgEl = document.getElementById('msg');
const keys = new Set();
let score=0, won=false, message='', messageTimer=0, entities=[], layout, last=0, startFired=false;
window.addEventListener('keydown', e => { keys.add(e.code); if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault(); });
window.addEventListener('keyup', e => keys.delete(e.code));
function findType(id){ return project.objectTypes.find(t=>t.id===id); }
function overlaps(a,b){ return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y; }
function roundRect(x,y,w,h,r){ const R=Math.min(r,w/2,h/2); ctx.beginPath(); ctx.moveTo(x+R,y); ctx.arcTo(x+w,y,x+w,y+h,R); ctx.arcTo(x+w,y+h,x,y+h,R); ctx.arcTo(x,y+h,x,y,R); ctx.arcTo(x,y,x+w,y,R); ctx.closePath(); }
function setMsg(t, persistent){ message=t; messageTimer=persistent?999:2.2; msgEl.textContent=t; msgEl.classList.toggle('show', !!t); }
function boot(){
  layout = project.layouts[0]; score=0; won=false; setMsg('', false); startFired=false; scoreEl.textContent='0';
  entities = layout.instances.map(inst => { const t=findType(inst.typeId); return { id:inst.id, typeId:inst.typeId, role:t?.role||'sprite', color:t?.color||'#fff', x:inst.x, y:inst.y, w:inst.width, h:inst.height, vx:0, vy:0, onGround:false, dead:false }; });
  last = performance.now(); requestAnimationFrame(loop);
}
function apply(action, extra={}){
  if(!action) return;
  if(action.type==='add_score'){ score += Number(action.points||1); scoreEl.textContent=String(score); }
  if(action.type==='destroy_other' && extra.other) extra.other.dead=true;
  if(action.type==='set_text'){ if(!won) setMsg(action.text||'', false); }
  if(action.type==='restart') boot();
  if(action.type==='win'){ won=true; setMsg(action.text||'Победа!', true); }
  if(action.type==='set_vel_x'){ const p=entities.find(e=>e.role==='player'&&!e.dead); if(p) p.vx=Number(action.value||0); }
  if(action.type==='set_vel_y'){ const p=entities.find(e=>e.role==='player'&&!e.dead); if(p) p.vy=Number(action.value||0); }
}
function run(phase, extra={}){
  for(const ev of project.events||[]){
    const c=ev.condition; let ok=false;
    if(phase==='start' && c.type==='on_start') ok=true;
    if(phase==='tick' && c.type==='every_tick') ok=true;
    if(phase==='tick' && c.type==='key_down' && keys.has(c.key||'Space')) ok=true;
    if(phase==='tick' && c.type==='score_gte' && score>=Number(c.score||0)) ok=true;
    if(phase==='collision' && c.type==='collision'){
      if(extra.typeA===c.typeA && extra.typeB===c.typeB) ok=true;
      if(extra.typeA===c.typeB && extra.typeB===c.typeA) ok=true;
    }
    if(ok) apply(ev.action, extra);
  }
}
function loop(now){
  const dt=Math.min(0.033,(now-last)/1000); last=now;
  if(!startFired){ startFired=true; run('start'); }
  if(!won){
    if(messageTimer>0){ messageTimer-=dt; if(messageTimer<=0) setMsg('', false); }
    const solids=entities.filter(e=>!e.dead && findType(e.typeId)?.solid);
    const players=entities.filter(e=>e.role==='player'&&!e.dead);
    for(const p of players){
      const speed=220; p.vx=0;
      if(keys.has('ArrowLeft')||keys.has('KeyA')) p.vx=-speed;
      if(keys.has('ArrowRight')||keys.has('KeyD')) p.vx=speed;
      p.vy += 1400*dt;
      if((keys.has('ArrowUp')||keys.has('KeyW')||keys.has('Space')) && p.onGround){ p.vy=-520; p.onGround=false; }
      p.x += p.vx*dt; p.onGround=false;
      for(const s of solids){ if(!overlaps(p,s)) continue; if(p.vx>0) p.x=s.x-p.w; else if(p.vx<0) p.x=s.x+s.w; }
      p.y += p.vy*dt;
      for(const s of solids){ if(!overlaps(p,s)) continue; if(p.vy>0){ p.y=s.y-p.h; p.vy=0; p.onGround=true; } else if(p.vy<0){ p.y=s.y+s.h; p.vy=0; } }
      p.x=Math.max(0,Math.min(layout.width-p.w,p.x));
      if(p.y>layout.height+80){ boot(); return; }
    }
    for(const e of entities.filter(x=>x.role==='enemy'&&!x.dead)){ if(!e._dir) e._dir=1; e.x += e._dir*60*dt; if(e.x<20||e.x+e.w>layout.width-20) e._dir*=-1; }
    for(const p of players){
      for(const other of entities){
        if(other.dead||other===p||!overlaps(p,other)) continue;
        if(other.role==='enemy'){ boot(); return; }
        run('collision', { typeA:p.typeId, typeB:other.typeId, other });
      }
    }
    entities = entities.filter(e=>!e.dead);
    if(!won) run('tick');
  }
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle=layout.background||'#143047'; ctx.fillRect(0,0,layout.width,layout.height);
  for(const e of entities){ ctx.fillStyle=e.color; roundRect(e.x,e.y,e.w,e.h,8); ctx.fill(); }
  requestAnimationFrame(loop);
}
boot();
</script>
</body>
</html>`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
