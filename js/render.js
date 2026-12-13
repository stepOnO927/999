'use strict';
// ===== 渲染 =====
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const VIEW = { scale: 1, css: 1, left: 0, top: 0 };
let bgCache = null;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = Math.floor(W * s) + 'px';
  canvas.style.height = Math.floor(H * s) + 'px';
  canvas.width = Math.round(W * s * dpr);
  canvas.height = Math.round(H * s * dpr);
  VIEW.scale = s * dpr; VIEW.css = s;
  const r = canvas.getBoundingClientRect();
  VIEW.left = r.left; VIEW.top = r.top;
  document.documentElement.style.setProperty('--ui-scale', Math.max(0.6, Math.min(1.25, s)));
  bgCache = null;
}

const glowCache = {};
function glowSprite(color) {
  let c = glowCache[color];
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, hexA(color, 0.9)); gr.addColorStop(0.2, hexA(color, 0.45));
  gr.addColorStop(0.5, hexA(color, 0.12)); gr.addColorStop(1, hexA(color, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowCache[color] = c;
  return c;
}
function glow(x, y, r, color, a = 1) {
  ctx.globalAlpha = a;
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
function poly(x, y, r, n, rot) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + i * TAU / n;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
}
function ship(x, y, a, r) {
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5);
  ctx.lineTo(x + Math.cos(a + 2.4) * r, y + Math.sin(a + 2.4) * r);
  ctx.lineTo(x + Math.cos(a + Math.PI) * r * 0.45, y + Math.sin(a + Math.PI) * r * 0.45);
  ctx.lineTo(x + Math.cos(a - 2.4) * r, y + Math.sin(a - 2.4) * r);
  ctx.closePath();
}

function buildBg() {
  bgCache = document.createElement('canvas');
  bgCache.width = canvas.width; bgCache.height = canvas.height;
  const b = bgCache.getContext('2d');
  b.setTransform(VIEW.scale, 0, 0, VIEW.scale, 0, 0);
  const gr = b.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, 800);
  gr.addColorStop(0, '#0b1024'); gr.addColorStop(1, '#03040a');
  b.fillStyle = gr; b.fillRect(0, 0, W, H);
  b.strokeStyle = 'rgba(77,243,255,0.05)'; b.lineWidth = 1;
  for (let x = AR.x0; x <= AR.x1; x += 40) { b.beginPath(); b.moveTo(x, AR.y0); b.lineTo(x, AR.y1); b.stroke(); }
  for (let y = AR.y0; y <= AR.y1; y += 40) { b.beginPath(); b.moveTo(AR.x0, y); b.lineTo(AR.x1, y); b.stroke(); }
  b.strokeStyle = 'rgba(77,243,255,0.09)';
  for (let x = AR.x0; x <= AR.x1; x += 200) { b.beginPath(); b.moveTo(x, AR.y0); b.lineTo(x, AR.y1); b.stroke(); }
  for (let y = AR.y0; y <= AR.y1; y += 200) { b.beginPath(); b.moveTo(AR.x0, y); b.lineTo(AR.x1, y); b.stroke(); }
  // 星点
  for (let i = 0; i < 140; i++) {
    b.fillStyle = `rgba(200,220,255,${Math.random() * 0.25})`;
    b.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
  }
  // 顶部 HUD 底
  const hg = b.createLinearGradient(0, 0, 0, AR.y0);
  hg.addColorStop(0, 'rgba(5,8,20,0.95)'); hg.addColorStop(1, 'rgba(5,8,20,0.6)');
  b.fillStyle = hg; b.fillRect(0, 0, W, AR.y0 - 6);
}

// ---------- 主菜单背景（吸引模式）----------
const attract = { t: 0, ghosts: [] };
for (let i = 0; i < 6; i++) attract.ghosts.push({ ph: i * 1.1, c: ECHO_COLORS[i], trail: [] });
function renderAttract(dt) {
  attract.t += dt;
  ctx.setTransform(VIEW.scale, 0, 0, VIEW.scale, 0, 0);
  if (!bgCache) buildBg();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgCache, 0, 0);
  ctx.setTransform(VIEW.scale, 0, 0, VIEW.scale, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  for (const g of attract.ghosts) {
    const t = attract.t * 0.35 + g.ph;
    const x = W / 2 + Math.sin(t * 1.3) * 430 + Math.sin(t * 0.7 + g.ph) * 120;
    const y = H / 2 + 40 + Math.sin(t * 1.9 + g.ph * 2) * 220;
    g.trail.push([x, y]); if (g.trail.length > 70) g.trail.shift();
    ctx.strokeStyle = hexA(g.c, 0.25); ctx.lineWidth = 2;
    ctx.beginPath();
    g.trail.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
    ctx.stroke();
    glow(x, y, 40, g.c, 0.5);
    const p = g.trail[g.trail.length - 2] || [x, y];
    ctx.fillStyle = hexA(g.c, 0.7);
    ship(x, y, Math.atan2(y - p[1], x - p[0]), 9); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

// ---------- 游戏渲染 ----------
function renderGame() {
  if (!bgCache) buildBg();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgCache, 0, 0);
  const sh = Save.data.settings.reducedFx ? 0 : G.shake;
  const sx = sh ? vr(-sh, sh) : 0, sy = sh ? vr(-sh, sh) : 0;
  ctx.setTransform(VIEW.scale, 0, 0, VIEW.scale, sx * VIEW.scale, sy * VIEW.scale);
  const p = G.player, s = G.stats;
  const beat = 1 - G.beat;
  ctx.save();
  ctx.beginPath(); ctx.rect(AR.x0 - 4, AR.y0 - 4, AR.x1 - AR.x0 + 8, AR.y1 - AR.y0 + 8); ctx.clip();

  // 场地边框
  ctx.strokeStyle = hexA('#4df3ff', 0.35 + 0.25 * beat * beat);
  ctx.lineWidth = 2;
  ctx.strokeRect(AR.x0, AR.y0, AR.x1 - AR.x0, AR.y1 - AR.y0);
  // 时滞力场
  if (s.stasis) {
    const R = 130 + 35 * s.stasis;
    ctx.fillStyle = 'rgba(120,200,255,0.05)';
    ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,200,255,0.18)'; ctx.setLineDash([6, 10]); ctx.lineDashOffset = -G.time * 20;
    ctx.stroke(); ctx.setLineDash([]);
  }
  // 冻结
  if (G.freeze > 0) { ctx.fillStyle = `rgba(255,204,77,${Math.min(0.08, G.freeze * 0.1)})`; ctx.fillRect(AR.x0, AR.y0, AR.x1 - AR.x0, AR.y1 - AR.y0); }

  ctx.globalCompositeOperation = 'lighter';
  // 地雷
  for (const m of G.mines) {
    const blink = m.arm > 0 ? 0.3 : 0.6 + 0.4 * Math.sin(G.time * 10 + m.x);
    glow(m.x, m.y, 16, m.color, blink * 0.7);
    ctx.strokeStyle = hexA(m.color, blink); ctx.lineWidth = 1.5;
    poly(m.x, m.y, 6, 4, G.time * 2); ctx.stroke();
  }
  // 拾取物
  for (const o of G.pickups) {
    const fade = o.t > 13 ? 0.4 + 0.4 * Math.sin(o.t * 20) : 1;
    if (o.kind === 'shard') {
      glow(o.x, o.y, 10, '#7dffe0', 0.5 * fade);
      ctx.fillStyle = hexA('#bfffee', fade);
      poly(o.x, o.y, 3.5, 4, G.time * 3 + o.x); ctx.fill();
    } else {
      const pul = 1 + 0.15 * Math.sin(o.t * 8);
      glow(o.x, o.y, 22 * pul, '#ff4f7b', 0.7);
      ctx.fillStyle = '#ff7b9b';
      ctx.font = `${Math.round(16 * pul)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('♥', o.x, o.y + 1);
    }
  }
  // 刷怪预警
  for (const w of G.warns) {
    const k = 1 - w.t / w.max;
    const col = w.type === 'boss' ? BOSSES[w.bossIdx].color : ENEMY[w.type].color;
    const R = w.r * (2.6 - 1.6 * k);
    ctx.strokeStyle = hexA(col, 0.25 + 0.5 * k); ctx.lineWidth = w.type === 'boss' ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(w.x, w.y, R, 0, TAU); ctx.stroke();
    if (w.type === 'boss') { glow(w.x, w.y, 120 * k + 20, col, 0.5); }
    ctx.beginPath(); ctx.moveTo(w.x - 5, w.y - 5); ctx.lineTo(w.x + 5, w.y + 5); ctx.moveTo(w.x + 5, w.y - 5); ctx.lineTo(w.x - 5, w.y + 5); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';

  // 回声未来轨迹 + 共振连线
  const f0 = G.loopFrame;
  for (const e of G.echoes) {
    ctx.strokeStyle = hexA(e.color, 0.18); ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 6]);
    ctx.beginPath();
    let started = false;
    for (let k = 0; k <= 75; k += 3) {
      const f = Math.min(f0 + k, LOOP_FRAMES - 1) * 3;
      const x = e.rec[f], y = e.rec[f + 1];
      started ? ctx.lineTo(x, y) : (ctx.moveTo(x, y), started = true);
    }
    ctx.stroke(); ctx.setLineDash([]);
  }
  // 下个循环回声起点标记（最后 2 秒提示）
  if (G.loopFrame > LOOP_FRAMES - 120) {
    const a = (G.loopFrame - (LOOP_FRAMES - 120)) / 120;
    for (const e of G.echoes) {
      ctx.strokeStyle = hexA(e.color, 0.5 * a);
      ctx.beginPath(); ctx.arc(e.rec[0], e.rec[1], 14 + 6 * Math.sin(G.time * 12), 0, TAU); ctx.stroke();
    }
    ctx.strokeStyle = hexA('#ffffff', 0.5 * a);
    ctx.beginPath(); ctx.arc(G.rec[0], G.rec[1], 16, 0, TAU); ctx.stroke();
  }
  const rr = s.resRadius;
  ctx.globalCompositeOperation = 'lighter';
  for (const e of G.echoes) {
    if (e.spawnT > 0) continue;
    const d = Math.sqrt(dist2(p.x, p.y, e.x, e.y));
    if (d < rr) {
      const a = (1 - d / rr) * 0.8;
      ctx.strokeStyle = hexA(e.color, a); ctx.lineWidth = 2 + 2 * beat;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(e.x, e.y); ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  // 共振半径提示
  ctx.strokeStyle = 'rgba(77,243,255,0.07)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.stroke();

  // 终末钟的指针
  for (const e of G.enemies) if (e.bossId === 'clock' && e.hands && e.spawnT <= 0) {
    for (const h of e.hands) {
      const bx = e.x + Math.cos(h.a) * h.len, by = e.y + Math.sin(h.a) * h.len;
      if (h.warm > 0) {
        ctx.strokeStyle = hexA('#ffcc4d', 0.25 + 0.25 * Math.sin(G.time * 20)); ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,180,60,0.25)'; ctx.lineWidth = 16;
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(bx, by); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,220,120,0.9)'; ctx.lineWidth = 5; ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  }

  // 敌人
  for (const e of G.enemies) if (!e.dead) {
    drawEnemy(e);
    if (e.eraseHold > 0) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 10, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(e.eraseHold / ((e.boss ? 0.32 : 0.22) + G.stats.echoGuard), 0, 1)); ctx.stroke();
    }
  }

  // 回声
  for (const e of G.echoes) {
    const a = e.spawnT > 0 ? 0.25 : 0.62;
    ctx.globalCompositeOperation = 'lighter';
    glow(e.x, e.y, e.res ? 34 : 26, e.color, e.res ? 0.7 : 0.45);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = hexA(e.color, a * 0.5);
    ctx.strokeStyle = hexA(e.flash > 0 ? '#ffffff' : e.color, a + 0.2); ctx.lineWidth = 1.5;
    ship(e.x, e.y, e.aim, 10); ctx.fill(); ctx.stroke();
    if (e.mirror) { ctx.strokeStyle = hexA(e.color, 0.5); ctx.beginPath(); ctx.arc(e.x, e.y, 15, 0, TAU); ctx.stroke(); }
  }

  // 玩家
  if (G.state !== 'over') {
    for (const t of p.trail) { ctx.fillStyle = hexA(G.core.color, t.life * 1.6); ship(t.x, t.y, t.a, 10); ctx.fill(); }
    const blink = !Save.data.settings.reducedFx && p.inv > 0 && p.dashT <= 0 && Math.floor(G.time * 10) % 2 === 0;
    if (!blink) {
      ctx.globalCompositeOperation = 'lighter';
      glow(p.x, p.y, 34 + p.res * 6, G.core.color, 0.8);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#eaffff';
      ctx.strokeStyle = G.core.color; ctx.lineWidth = 2;
      ship(p.x, p.y, p.aim, 11); ctx.fill(); ctx.stroke();
    }
    if (G.surge > 0) { ctx.strokeStyle = '#7dffe0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x,p.y,25,-Math.PI/2,-Math.PI/2 + TAU*G.surge/3); ctx.stroke(); }
    // 冲刺就绪环
    if (p.dashCd > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 18, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - p.dashCd / s.dashCd)); ctx.stroke();
    }
  }

  // 子弹
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const b of G.bullets) {
    const sp = Math.hypot(b.vx, b.vy) || 1;
    const lx = b.vx / sp * (b.r * 3), ly = b.vy / sp * (b.r * 3);
    ctx.strokeStyle = hexA(b.color, b.echo ? 0.45 : 0.6); ctx.lineWidth = b.r * 1.8;
    ctx.beginPath(); ctx.moveTo(b.x - lx, b.y - ly); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = b.crit ? '#ffe680' : (b.echo ? hexA('#ffffff', 0.55) : '#ffffff'); ctx.lineWidth = b.r * 0.8;
    ctx.stroke();
  }
  // 环绕碎片
  if (s.orbitals) {
    const owners = [[p.x, p.y, G.core.color]];
    for (const e of G.echoes) if (e.spawnT <= 0) owners.push([e.x, e.y, e.color]);
    for (const [ox, oy, c] of owners) for (let k = 0; k < s.orbitals; k++) {
      const a = G.time * 3.4 + k * TAU / s.orbitals;
      const x = ox + Math.cos(a) * 48, y = oy + Math.sin(a) * 48;
      glow(x, y, 16, c, 0.7);
      ctx.fillStyle = '#fff'; poly(x, y, 5, 3, a * 2); ctx.fill();
    }
  }
  // 粒子
  for (const q of (Save.data.settings.reducedFx ? G.particles.slice(0, 90) : G.particles)) {
    const a = q.life / q.max;
    ctx.strokeStyle = hexA(q.color, a); ctx.lineWidth = q.size;
    ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); ctx.stroke();
  }
  // 冲击环
  for (const r of G.rings) {
    const k = 1 - r.life / r.max;
    ctx.strokeStyle = hexA(r.color, (1 - k) * 0.8); ctx.lineWidth = 3 * (1 - k) + 1;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (0.2 + 0.8 * Math.sqrt(k)), 0, TAU); ctx.stroke();
  }
  // 闪电
  for (const bo of G.bolts) {
    ctx.strokeStyle = hexA('#9fe8ff', bo.life / 0.15); ctx.lineWidth = 2;
    ctx.beginPath();
    bo.pts.forEach(([x, y], i) => {
      if (!i) { ctx.moveTo(x, y); return; }
      const [px, py] = bo.pts[i - 1];
      for (let k = 1; k <= 4; k++) { const t = k / 5; ctx.lineTo(lerp(px, x, t) + vr(-8, 8), lerp(py, y, t) + vr(-8, 8)); }
      ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  // 敌弹（高对比度：亮核 + 色环）
  for (const b of G.ebullets) {
    ctx.globalCompositeOperation = 'lighter';
    glow(b.x, b.y, b.r * 3, b.color, 0.55);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.5, 0, TAU); ctx.fill();
  }
  // 漂浮文字
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of G.texts) {
    ctx.globalAlpha = Math.min(1, t.life / t.max * 2);
    ctx.font = 'bold 14px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = t.color; ctx.fillText(t.str, t.x, t.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  ctx.setTransform(VIEW.scale, 0, 0, VIEW.scale, 0, 0);
  drawHUD();
}

function drawEnemy(e) {
  const fl = e.flash > 0;
  const col = fl ? '#ffffff' : e.color;
  let a = 1;
  if (e.spawnT > 0) a = 1 - e.spawnT / (e.boss ? 0.6 : 0.3);
  ctx.globalAlpha = a;
  ctx.globalCompositeOperation = 'lighter';
  glow(e.x, e.y, e.r * 2.4, e.elite ? '#ffcc4d' : e.color, e.boss ? 0.7 : 0.45);
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = 2;
  ctx.strokeStyle = col; ctx.fillStyle = hexA(e.color, fl ? 0.9 : 0.25);
  const r = e.r;
  switch (e.type) {
    case 'mite': case 'mini': poly(e.x, e.y, r, 4, e.ang); ctx.fill(); ctx.stroke(); break;
    case 'dart': {
      if (e.st === 0) {
        ctx.strokeStyle = hexA('#ffe14d', 0.15 + 0.4 * (e.t / 0.85)); ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.ang) * 300, e.y + Math.sin(e.ang) * 300); ctx.stroke();
        ctx.setLineDash([]); ctx.strokeStyle = col;
      }
      ship(e.x, e.y, e.ang, r); ctx.fill(); ctx.stroke(); break;
    }
    case 'spitter': poly(e.x, e.y, r, 6, e.ang); ctx.fill(); ctx.stroke();
      if (e.cd < 0.5) { ctx.fillStyle = hexA('#ffffff', 1 - e.cd * 2); ctx.beginPath(); ctx.arc(e.x, e.y, 4, 0, TAU); ctx.fill(); }
      break;
    case 'splitter': poly(e.x, e.y, r, 5, e.ang); ctx.fill(); ctx.stroke(); poly(e.x, e.y, r * 0.5, 5, -e.ang); ctx.stroke(); break;
    case 'eraser': {
      if (e.tgt && G.echoes.includes(e.tgt)) {
        ctx.strokeStyle = 'rgba(255,79,107,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([2, 6]);
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.tgt.x, e.tgt.y); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 2;
      }
      ctx.strokeStyle = fl ? '#fff' : '#ff4f6b';
      poly(e.x, e.y, r, 4, e.ang); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(e.x - r * 0.6, e.y - r * 0.6); ctx.lineTo(e.x + r * 0.6, e.y + r * 0.6);
      ctx.moveTo(e.x + r * 0.6, e.y - r * 0.6); ctx.lineTo(e.x - r * 0.6, e.y + r * 0.6); ctx.stroke();
      break;
    }
    case 'brute': {
      if (e.st === 1) { ctx.strokeStyle = hexA('#ff9a3d', 0.6); ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.ang) * 340, e.y + Math.sin(e.ang) * 340); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = col; }
      poly(e.x, e.y, r, 8, e.t * 0.3); ctx.fill(); ctx.stroke(); poly(e.x, e.y, r * 0.55, 8, -e.t * 0.3); ctx.stroke(); break;
    }
    case 'pulsar': {
      ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.fill(); ctx.stroke();
      const k = 1 - e.cd / 3.2;
      ctx.strokeStyle = hexA('#4d9dff', k); ctx.beginPath(); ctx.arc(e.x, e.y, r + 4 + k * 10, 0, TAU); ctx.stroke();
      break;
    }
    case 'boss': drawBoss(e, col); break;
  }
  if (e.elite) { ctx.strokeStyle = 'rgba(255,204,77,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(e.x, e.y, r + 6, 0, TAU); ctx.stroke(); }
  // 血条（非小怪）
  if (!e.boss && e.hp < e.maxHp && e.maxHp > 8) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(e.x - r, e.y - r - 8, r * 2, 3);
    ctx.fillStyle = e.color; ctx.fillRect(e.x - r, e.y - r - 8, r * 2 * Math.max(0, e.hp / e.maxHp), 3);
  }
  ctx.globalAlpha = 1;
}

function drawBoss(e, col) {
  const r = e.r, t = G.time;
  switch (e.bossId) {
    case 'metronome':
      poly(e.x, e.y, r, 3, -Math.PI / 2); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(Math.sin(t * Math.PI * (e.phase === 2 ? 1.33 : 1)) * 0.6);
      ctx.beginPath(); ctx.moveTo(0, r * 0.3); ctx.lineTo(0, -r * 1.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -r * 0.8, 5, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.restore();
      break;
    case 'mirror':
      poly(e.x, e.y, r, 4, t); ctx.fill(); ctx.stroke();
      poly(e.x, e.y, r * 0.6, 4, -t * 1.5); ctx.stroke();
      ctx.fillStyle = '#fff'; ship(e.x, e.y, e.ang, 9); ctx.fill();
      break;
    case 'devourer': {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const a = i * TAU / 24;
        const rr = r * (1 + 0.12 * Math.sin(a * 5 + t * 4));
        const x = e.x + Math.cos(a) * rr, y = e.y + Math.sin(a) * rr;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#05060d'; ctx.beginPath(); ctx.arc(e.x, e.y, r * 0.45, 0, TAU); ctx.fill();
      ctx.strokeStyle = col; ctx.stroke();
      break;
    }
    case 'clock':
      ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = i * TAU / 12;
        ctx.beginPath(); ctx.moveTo(e.x + Math.cos(a) * r * 0.75, e.y + Math.sin(a) * r * 0.75);
        ctx.lineTo(e.x + Math.cos(a) * r * 0.92, e.y + Math.sin(a) * r * 0.92); ctx.stroke();
      }
      break;
  }
}

function drawHUD() {
  const p = G.player, s = G.stats;
  const F = '"Orbitron", "Noto Sans SC", "Microsoft YaHei", sans-serif';
  ctx.textBaseline = 'middle';
  // 生命
  for (let i = 0; i < s.maxHp; i++) {
    const x = 34 + i * Math.min(24, 228 / s.maxHp), y = 26;
    const full = i < p.hp;
    if (full) { ctx.globalCompositeOperation = 'lighter'; glow(x, y, 16, '#ff4f7b', 0.5); ctx.globalCompositeOperation = 'source-over'; }
    ctx.fillStyle = full ? '#ff5f86' : 'rgba(255,95,134,0.12)';
    ctx.strokeStyle = full ? '#ffc2d1' : 'rgba(255,95,134,0.4)'; ctx.lineWidth = 1.5;
    poly(x, y, 9, 6, Math.PI / 6); ctx.fill(); ctx.stroke();
  }
  // 冲刺
  ctx.font = `600 11px ${F}`; ctx.textAlign = 'left';
  const dr = p.dashCd > 0 ? 1 - p.dashCd / s.dashCd : 1;
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(24, 46, 120, 5);
  ctx.fillStyle = dr >= 1 ? '#4df3ff' : 'rgba(77,243,255,0.5)'; ctx.fillRect(24, 46, 120 * dr, 5);
  ctx.fillStyle = 'rgba(200,230,255,0.6)'; ctx.fillText(dr >= 1 ? 'DASH 就绪' : 'DASH', 150, 49);

  // 时间轴
  const tx = 420, tw = 440, ty = 34;
  const k = G.loopFrame / LOOP_FRAMES;
  ctx.textAlign = 'center';
  ctx.font = `700 15px ${F}`;
  ctx.fillStyle = '#dff9ff';
  const loopLabel = G.endless ? `LOOP ${G.loop} · 无尽` : G.loop > FINAL_LOOP ? `LOOP ${G.loop} · 加时` : `LOOP ${String(G.loop).padStart(2, '0')} / ${FINAL_LOOP}`;
  ctx.fillText(loopLabel, W / 2, 14);
  ctx.fillStyle = 'rgba(77,243,255,0.1)'; ctx.fillRect(tx, ty - 5, tw, 10);
  const late = k > 0.85;
  ctx.fillStyle = late ? '#ffd27d' : '#4df3ff';
  ctx.fillRect(tx, ty - 5, tw * k, 10);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  for (let i = 1; i < LOOP_SEC; i++) ctx.fillRect(tx + tw * i / LOOP_SEC - 0.5, ty - 5, 1, 10);
  ctx.font = `600 11px ${F}`; ctx.fillStyle = 'rgba(200,230,255,0.75)';
  ctx.fillText(`${(LOOP_SEC - G.loopFrame / FPS).toFixed(1)}s`, tx + tw + 28, ty);
  // 回声槽
  const slots = s.echoSlots;
  const sx0 = W / 2 - (slots - 1) * 11;
  for (let i = 0; i < slots; i++) {
    const e = G.echoes[i];
    ctx.strokeStyle = e ? e.color : 'rgba(255,255,255,0.25)'; ctx.fillStyle = e ? hexA(e.color, 0.6) : 'transparent';
    ctx.lineWidth = 1.5;
    poly(sx0 + i * 22, 54, 6, 4, Math.PI / 4); if (e) ctx.fill(); ctx.stroke();
  }
  ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(200,230,255,0.55)'; ctx.font = `500 11px ${F}`;
  ctx.fillText('回声', sx0 - 14, 54);
  // 共振
  if (p.res > 0) {
    ctx.textAlign = 'left'; ctx.font = `700 13px ${F}`;
    ctx.fillStyle = ECHO_COLORS[p.res];
    ctx.fillText(`共振 ×${p.res}  +${Math.round(p.res * s.resBonus * 100)}%`, 250, 46);
  }
  ctx.textAlign = 'right'; ctx.font = `600 11px ${F}`; ctx.fillStyle = '#a8c7dc';
  ctx.fillText(G.endless ? `首领 ${G.bossKills}` : `首领 ${G.bossKills}/4`, 1000, 15);
  ctx.fillStyle = 'rgba(125,255,224,.12)'; ctx.fillRect(914, 29, 86, 6);
  ctx.fillStyle = '#7dffe0'; ctx.fillRect(914,29,86 * (G.surge > 0 ? G.surge / 3 : G.sync / 100),6);
  ctx.fillText(G.surge > 0 ? '同步爆发' : G.sync >= 100 ? 'Q · 同步就绪' : `同步 ${Math.floor(G.sync)}%`, 1000, 49);
  // 右侧：碎片 / 分数
  ctx.textAlign = 'right';
  ctx.font = `700 16px ${F}`; ctx.fillStyle = '#7dffe0';
  ctx.fillText(`◆ ${G.shards}`, W - 28, 22);
  ctx.font = `600 12px ${F}`; ctx.fillStyle = 'rgba(220,235,255,0.7)';
  ctx.fillText(`SCORE ${Math.floor(G.score).toLocaleString()}`, W - 28, 46);
  if (G.daily) { ctx.fillStyle = '#ffcc4d'; ctx.fillText('每日挑战', W - 170, 46); }
  if (G.entropy) { ctx.fillStyle = '#ff7ad9'; ctx.fillText(`熵 ${G.entropy}`, W - 170, 22); }

  // 首领血条
  if (G.boss && G.boss.spawnT <= 0) {
    const b = G.boss;
    const bw = 560, bx = W / 2 - bw / 2, by = AR.y0 + 14;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx - 2, by - 2, bw + 4, 12);
    ctx.fillStyle = b.color; ctx.fillRect(bx, by, bw * Math.max(0, b.hp / b.maxHp), 8);
    ctx.fillStyle = '#fff'; ctx.fillRect(bx + bw * 0.5 - 1, by - 2, 2, 12);
    ctx.textAlign = 'center'; ctx.font = `700 12px ${F}`; ctx.fillStyle = b.color;
    ctx.fillText(`${b.name}${b.phase === 2 ? ' · 狂暴' : ''}`, W / 2, by + 22);
  }

  // 横幅
  if (G.banner) {
    const bn = G.banner;
    const a = Math.min(1, bn.t * 2, (bn.big ? 3.2 : 2) - bn.t + 0.4);
    ctx.globalAlpha = Math.max(0, a);
    ctx.textAlign = 'center';
    ctx.font = `900 ${bn.big ? 54 : 40}px ${F}`;
    ctx.fillStyle = bn.color;
    ctx.shadowColor = bn.color; ctx.shadowBlur = 20;
    ctx.fillText(bn.text, W / 2, H / 2 - 40);
    ctx.shadowBlur = 0;
    ctx.font = `500 16px "Noto Sans SC", "Microsoft YaHei", sans-serif`; ctx.fillStyle = '#dfe8ff';
    ctx.fillText(bn.sub, W / 2, H / 2 + 8);
    ctx.globalAlpha = 1;
  }
  // 首次提示
  if (G.loop === 1 && G.hintT > 0 && !G.banner) {
    ctx.globalAlpha = Math.min(1, G.hintT);
    ctx.textAlign = 'center'; ctx.font = `500 14px "Noto Sans SC", "Microsoft YaHei", sans-serif`;
    ctx.fillStyle = 'rgba(220,240,255,0.8)';
    ctx.fillText(Input.touchMode ? '左侧拖动移动 · 自动瞄准射击 · 右侧点按冲刺' : 'WASD 移动 · 鼠标瞄准（自动射击）· 空格/右键 冲刺', W / 2, AR.y1 - 40);
    ctx.globalAlpha = 1;
  }
  // 受伤 / 闪光 / 低血
  if (!Save.data.settings.reducedFx && G.hurtFlash > 0) { ctx.fillStyle = `rgba(255,40,80,${G.hurtFlash * 0.6})`; ctx.fillRect(0, 0, W, H); }
  if (!Save.data.settings.reducedFx && G.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${G.flash * 0.6})`; ctx.fillRect(0, 0, W, H); }
  if (p.hp === 1 && G.state === 'play') {
    const v = 0.18 + 0.1 * Math.sin(G.time * 6);
    const gr = ctx.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 760);
    gr.addColorStop(0, 'rgba(255,0,60,0)'); gr.addColorStop(1, `rgba(255,0,60,${v})`);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  }
}

