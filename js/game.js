'use strict';
// ===== 回响循环 · 核心逻辑 =====
const W = 1280, H = 720;
const AR = { x0: 22, y0: 72, x1: 1258, y1: 702 };
const ACX = (AR.x0 + AR.x1) / 2, ACY = (AR.y0 + AR.y1) / 2;
const FPS = 60, DT = 1 / FPS, LOOP_SEC = 15, LOOP_FRAMES = LOOP_SEC * FPS, FINAL_LOOP = 20;
const ECHO_COLORS = ['#4df3ff', '#7d9bff', '#b07dff', '#ff7ad9', '#ffb86b', '#9dff7d', '#7dffe0', '#ffe07d', '#ff8a8a'];

let G = null;
let UID = 1;

// ---------- 开局 ----------
function newRun(opts = {}) {
  UID = 1;
  opts = { ...opts, entropy: clamp(Math.floor(Number(opts.entropy) || 0), 0, 5) };
  const seed = opts.seed != null ? opts.seed : (Math.random() * 1e9) | 0;
  setSeed(seed);
  const s = baseStats();
  const core = CORES.find(c => c.id === opts.core) || CORES[0];
  core.apply(s);
  const lab = opts.daily ? {} : Save.data.lab;
  s.maxHp += lab.hp || 0;
  s.echoSlots += lab.slot || 0;
  G = {
    opts: { ...opts, core: core.id, seed }, seed, core, entropy: opts.entropy, daily: !!opts.daily, dailyDate: opts.dailyDate || todayStr(), lab,
    stats: s, upgrades: {}, picks: [],
    state: 'play', loop: 1, loopFrame: 0, time: 0, frame: 0, endless: false,
    rec: null, echoes: [], enemies: [], bullets: [], ebullets: [], pickups: [], mines: [],
    warns: [], particles: [], texts: [], rings: [], bolts: [], explosions: [],
    plan: [], planIdx: 0,
    shards: 0, totalShards: 0, score: 0, kills: 0, bossKills: 0, echoesMade: 0, echoesLost: 0,
    rerollCost: 10, freeRerolls: lab.reroll || 0,
    shake: 0, flash: 0, hurtFlash: 0, freeze: 0, hitstop: 0, leechCount: 0,
    boss: null, nextBoss: 0, bossQueue: [], banner: null, bossReward: false, winTimer: -1, hintT: 8,
    sync: 0, surge: 0, surges: 0, resonanceTime: 0, rewardPaid: 0, runCounted: false, victoryCounted: false,
    beat: 0,
  };
  G.player = {
    x: ACX, y: ACY + 60, vx: 0, vy: 0, r: 10, hp: s.maxHp, aim: -Math.PI / 2,
    fireCd: 0, dashCd: 0, dashT: 0, ddx: 0, ddy: -1, inv: 0, res: 0, paradoxCd: 0, trail: [],
  };
  for (const id of core.starts || []) applyUpgrade(UPG[id], true);
  G.player.hp = G.stats.maxHp;
  startLoop();
}

function diff() {
  const L = G.endless ? G.loop : Math.min(G.loop, 24), E = G.entropy;
  return {
    hp: (1 + 0.12 * (L - 1) + (L > 20 ? 0.12 * (L - 20) : 0)) * (1 + 0.18 * E),
    spd: Math.min(1.6, 1 + 0.012 * L + 0.05 * E),
    budget: (7 + L * 3.3 + (L > 20 ? (L - 20) * 2 : 0)) * (1 + 0.12 * E),
    elite: E >= 2 ? Math.min(0.42, 0.03 + 0.008 * L + 0.02 * (E - 2)) : (L >= 13 ? 0.04 : 0),
  };
}

// ---------- 循环 ----------
function startLoop() {
  G.loopFrame = 0;
  G.rec = new Float32Array(LOOP_FRAMES * 3);
  G.ebullets.length = 0;
  for (const e of G.echoes) { e.fireCd = rand(0, 0.15); e.mineCd = 1.5; e.x = e.rec[0]; e.y = e.rec[1]; e.aim = e.rec[2]; e.lock = null; e.res = false; }
  G.player.inv = Math.max(G.player.inv, 0.65);
  if (typeof clearInput === "function") clearInput();
  planSpawns();
  if (G.loop % 5 === 0 && (G.endless || G.nextBoss < BOSSES.length)) {
    G.bossQueue.push(G.nextBoss++ % BOSSES.length);
  }
  if (!G.boss && G.bossQueue.length) {
    const bi = G.bossQueue.shift();
    const B = BOSSES[bi];
    G.warns.push({ x: ACX, y: bi === 3 ? ACY : AR.y0 + 160, t: 100, max: 100, type: 'boss', bossIdx: bi, r: B.r });
    G.banner = { text: B.name, sub: B.sub, t: 3.2, color: B.color, big: true };
    Sound.sfx.boss();
  } else {
    G.banner = { text: `LOOP ${String(G.loop).padStart(2, '0')}`, sub: G.boss ? `继续迎战 ${G.boss.name} · 不会跳过首领` : G.loop === 1 ? '你在这 15 秒内的一切行动都会被记录' : `${G.echoes.length} 个回声与你同行`, t: 2.0, color: '#4df3ff' };
    Sound.sfx.loop();
  }
  ringFx(G.player.x, G.player.y, 260, '#4df3ff', 0.5);
}

function endLoop() {
  // 把本次循环录制成回声
  makeEcho(G.rec, false);
  if (G.stats.mirror) makeEcho(mirrorRec(G.rec), true);
  while (G.echoes.length > G.stats.echoSlots) {
    const old = G.echoes.shift();
    burst(old.x, old.y, old.color, 18, 160);
  }
  Sound.sfx.echo();
  // Standard mode offers a small safety net without removing the need to fight.
  if (G.entropy === 0 && G.loop % 4 === 0 && G.player.hp <= 2 && G.player.hp > 0) healPlayer(1);
  G.score += 100 * G.loop * (1 + 0.25 * G.entropy);
  G.loop++;
  if (G.player.hp > 0) openUpgrade();
}

function makeEcho(rec, mirror) {
  const idx = G.echoesMade++;
  G.echoes.push({
    id: UID++, rec, mirror, x: rec[0], y: rec[1], aim: rec[2], fireCd: 0, mineCd: 1.5,
    color: ECHO_COLORS[idx % ECHO_COLORS.length], born: G.loop, spawnT: 0.6, flash: 0,
  });
}
function mirrorRec(rec) {
  const m = new Float32Array(rec.length);
  for (let i = 0; i < rec.length; i += 3) {
    m[i] = AR.x0 + AR.x1 - rec[i];
    m[i + 1] = rec[i + 1];
    m[i + 2] = Math.PI - rec[i + 2];
  }
  return m;
}

// ---------- 刷怪计划 ----------
function planSpawns() {
  const d = diff();
  const L = G.loop;
  const bossLoop = L % 5 === 0 || !!G.boss || G.bossQueue.length > 0;
  let budget = d.budget * (bossLoop ? 0.35 : 1);
  const pool = Object.entries(ENEMY).filter(([, v]) => v.unlock <= L && v.cost > 0);
  const wf = ([k]) => k === 'mite' ? Math.max(0.6, 2.4 - L * 0.1) : (k === 'brute' || k === 'pulsar') ? 0.55 : 1;
  const waves = Math.min(8, 3 + Math.floor(L / 3));
  const plan = [];
  for (let w = 0; w < waves; w++) {
    let wb = (budget / waves) * (0.75 + 0.5 * (waves > 1 ? w / (waves - 1) : 0));
    const baseF = 20 + Math.floor(w * (LOOP_FRAMES - 200) / waves);
    // 同一波次可能从同一侧涌入
    const side = randi(0, 3);
    while (wb > 0) {
      const [k, v] = weighted(pool, wf);
      plan.push({ f: baseF + randi(0, 70), type: k, side: RNG() < 0.6 ? side : -1 });
      wb -= v.cost;
    }
  }
  plan.sort((a, b) => a.f - b.f);
  G.plan = plan; G.planIdx = 0;
}

function spawnPoint(side) {
  const p = G.player;
  for (let tries = 0; tries < 20; tries++) {
    let x, y;
    if (side >= 0) {
      const m = 40;
      if (side === 0) { x = rand(AR.x0 + m, AR.x1 - m); y = AR.y0 + m; }
      else if (side === 1) { x = AR.x1 - m; y = rand(AR.y0 + m, AR.y1 - m); }
      else if (side === 2) { x = rand(AR.x0 + m, AR.x1 - m); y = AR.y1 - m; }
      else { x = AR.x0 + m; y = rand(AR.y0 + m, AR.y1 - m); }
    } else {
      x = rand(AR.x0 + 50, AR.x1 - 50); y = rand(AR.y0 + 50, AR.y1 - 50);
    }
    if (dist2(x, y, p.x, p.y) > 240 * 240) return [x, y];
  }
  return [AR.x0 + 50, AR.y0 + 50];
}

function spawnEnemy(type, x, y, elite) {
  const def = ENEMY[type];
  const d = diff();
  const hp = def.hp * d.hp * (elite ? 3 : 1);
  const e = {
    id: UID++, type, x, y, vx: 0, vy: 0, r: def.r * (elite ? 1.3 : 1), hp, maxHp: hp,
    spd: def.speed * d.spd * (elite ? 1.05 : 1), color: def.color, elite: !!elite,
    t: 0, st: 0, cd: rand(0.5, 2), ang: rand(0, TAU), flash: 0, orbCd: 0, spawnT: 0.3,
  };
  G.enemies.push(e);
  return e;
}

function spawnBoss(bi) {
  const B = BOSSES[bi];
  const L = G.loop;
  const hp = B.hp * (1 + 0.055 * (Math.min(L, 20) - 1)) * (1 + 0.18 * G.entropy) * (G.endless ? 1 + 0.10 * Math.max(0, L - 20) : 1);
  const e = {
    id: UID++, type: 'boss', bossId: B.id, def: B, name: B.name, x: ACX, y: bi === 3 ? ACY : AR.y0 + 160,
    vx: 0, vy: 0, r: B.r, hp, maxHp: hp, color: B.color, boss: true, t: 0, st: 0, cd: 1.5, cd2: 3, ang: 0,
    beat: 0, flash: 0, orbCd: 0, phase: 1, spawnT: 0.6, tx: ACX, ty: ACY,
  };
  if (B.id === 'clock') {
    e.hands = [
      { a: -Math.PI / 2, w: 0.42, len: 900, warm: 2.2 },
      { a: Math.PI / 6, w: -0.75, len: 430, warm: 2.2 },
    ];
  }
  G.enemies.push(e);
  G.boss = e;
  shake(16);
}

// ---------- 主更新 ----------
function step() {
  if (!G || G.state !== 'play') return;
  if (G.hitstop > 0) { G.hitstop -= DT; return; }
  G.frame++; G.time += DT;
  G.beat = (G.loopFrame % 30) / 30;

  // 执行刷怪计划
  if (G.winTimer > 0) {
    G.winTimer -= DT; G.time += DT; updateFx();
    if (G.winTimer <= 0) { G.state = 'win'; UI.showEnd(true); }
    return;
  }
  let alive = G.enemies.length + G.warns.length;
  while (G.planIdx < G.plan.length && G.plan[G.planIdx].f <= G.loopFrame && alive < 85) {
    const sp = G.plan[G.planIdx++];
    if ((sp.type === 'pulsar' || sp.type === 'brute') && G.enemies.filter(e => e.type === sp.type).length >= 4) continue;
    const [x, y] = spawnPoint(sp.side);
    const elite = RNG() < diff().elite;
    G.warns.push({ x, y, t: 50, max: 50, type: sp.type, elite, r: ENEMY[sp.type].r * (elite ? 1.3 : 1) });
    alive++;
  }
  for (let i = G.warns.length - 1; i >= 0; i--) {
    const w = G.warns[i];
    if (--w.t <= 0) {
      G.warns.splice(i, 1);
      if (w.type === 'boss') spawnBoss(w.bossIdx);
      else { const e = spawnEnemy(w.type, w.x, w.y, w.elite); burst(e.x, e.y, e.color, 8, 120); }
    }
  }

  if (G.freeze > 0) G.freeze -= DT;
  // Resonance uses the current recorded frame, not yesterday's echo position.
  const ef = G.loopFrame * 3;
  for (const e of G.echoes) { e.x = e.rec[ef]; e.y = e.rec[ef + 1]; }
  updatePlayer();
  updateEchoes();
  updateOrbitals();
  updateBullets();
  updateEnemies();
  if (G.state !== 'play') return;
  updateEBullets();
  if (G.state !== 'play') return;
  updatePickups();
  updateMines();
  processExplosions();
  updateFx();

  // 音乐强度
  Sound.setIntensity(0.35 + Math.min(0.65, G.enemies.length / 40) + (G.boss ? 0.3 : 0));

  // Record the final action even if the boss was defeated this frame.
  if (G.state !== 'play') return;
  if (G.winTimer > 0) return;
  G.loopFrame++;
  if (G.loopFrame >= LOOP_FRAMES) endLoop();
}

// ---------- 玩家 ----------
function updatePlayer() {
  const p = G.player, s = G.stats;
  let mx = 0, my = 0;
  const k = Input.keys;
  if (k.KeyW || k.ArrowUp) my -= 1;
  if (k.KeyS || k.ArrowDown) my += 1;
  if (k.KeyA || k.ArrowLeft) mx -= 1;
  if (k.KeyD || k.ArrowRight) mx += 1;
  if (Input.stick.active) { mx = Input.stick.dx; my = Input.stick.dy; }
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }

  // 瞄准
  const auto = Save.data.settings.autoAim || Input.touchMode;
  if (auto) {
    let best = null, bd = 1e12;
    for (const e of G.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const d = dist2(p.x, p.y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    if (best) p.aim = Math.atan2(best.y - p.y, best.x - p.x);
  } else {
    p.aim = Math.atan2(Input.my - p.y, Input.mx - p.x);
  }

  // 冲刺
  if (Input.dashPressed && p.dashCd <= 0) {
    if (ml > 0.1) { p.ddx = mx / Math.max(ml, 1e-6); p.ddy = my / Math.max(ml, 1e-6); }
    else { p.ddx = Math.cos(p.aim); p.ddy = Math.sin(p.aim); }
    p.dashT = 0.17; p.dashCd = s.dashCd; p.inv = Math.max(p.inv, 0.24);
    Sound.sfx.dash();
    for (let i = 0; i < 12; i++) G.particles.push({ x: p.x, y: p.y, vx: -p.ddx * vr(100, 300) + vr(-60, 60), vy: -p.ddy * vr(100, 300) + vr(-60, 60), life: 0.35, max: 0.35, color: G.core.color, size: 2 });
    if (s.chrono) {
      G.freeze = 0.8 * s.chrono;
      ringFx(p.x, p.y, 900, '#ffcc4d', 0.6);
    }
  }
  Input.dashPressed = false;

  if (p.dashT > 0) {
    p.dashT -= DT;
    const sp = s.speed * 3.6;
    p.vx = p.ddx * sp; p.vy = p.ddy * sp;
    if (G.frame % 2 === 0) p.trail.push({ x: p.x, y: p.y, a: p.aim, life: 0.25 });
  } else {
    const tx = mx * s.speed, ty = my * s.speed;
    p.vx = lerp(p.vx, tx, 0.28); p.vy = lerp(p.vy, ty, 0.28);
  }
  p.x = clamp(p.x + p.vx * DT, AR.x0 + p.r, AR.x1 - p.r);
  p.y = clamp(p.y + p.vy * DT, AR.y0 + p.r, AR.y1 - p.r);
  if (p.dashCd > 0) p.dashCd -= DT;
  if (p.inv > 0) p.inv -= DT;
  if (p.paradoxCd > 0) p.paradoxCd -= DT;
  for (let i = p.trail.length - 1; i >= 0; i--) if ((p.trail[i].life -= DT) <= 0) p.trail.splice(i, 1);

  // 共振：附近每个回声叠加一层（最多 3 层）
  let res = 0, touching = null;
  const rr = s.resRadius * s.resRadius;
  for (const e of G.echoes) {
    if (e.spawnT > 0) continue;
    const d = dist2(p.x, p.y, e.x, e.y);
    if (d < rr) res++;
    if (d < 24 * 24) touching = e;
  }
  p.res = Math.min(3, res);
  if (G.surge > 0) G.surge = Math.max(0, G.surge - DT);
  if (p.res > 0) {
    G.resonanceTime += DT;
    if (G.surge <= 0) G.sync = Math.min(100, G.sync + DT * (9 + 5 * p.res) * s.syncRate);
  }
  if (Input.syncPressed && G.sync >= 100 && G.surge <= 0) activateSync();
  Input.syncPressed = false;
  const mult = (1 + p.res * s.resBonus) * (G.surge > 0 ? 1.3 : 1);

  // 悖论冲击
  if (s.paradox && touching && p.paradoxCd <= 0) {
    p.paradoxCd = 2.4;
    const R = 140 + 35 * s.paradox;
    G.explosions.push({ x: p.x, y: p.y, r: R, dmg: s.dmg * (4 + 2.5 * s.paradox) * mult, color: '#ff5a5a', knock: 420, clear: true });
    Sound.sfx.paradox();
    shake(8);
    touching.flash = 0.3;
  }

  // 射击（始终自动射击）
  p.fireCd -= DT * mult;
  let n = 0;
  while (p.fireCd <= 0 && n++ < 4) { fire(p.x, p.y, p.aim, mult, false); p.fireCd += 1 / s.fireRate; }

  // 录制
  const i = G.loopFrame * 3;
  G.rec[i] = p.x; G.rec[i + 1] = p.y; G.rec[i + 2] = p.aim;
}

function activateSync() {
  const p = G.player;
  G.sync = 0; G.surge = 3; G.surges++;
  p.inv = Math.max(p.inv, 0.6);
  G.explosions.push({ x: p.x, y: p.y, r: 240, dmg: G.stats.dmg * 6, color: '#7dffe0', knock: 380, clear: true });
  ringFx(p.x, p.y, 320, '#7dffe0', 0.6);
  Sound.sfx.paradox();
  G.banner = { text: '同步爆发', sub: '3 秒内你与回声的伤害及射速提升', t: 1.8, color: '#7dffe0' };
}

function fire(x, y, aim, dmgMult, isEcho, color) {
  const s = G.stats;
  if (G.bullets.length >= 1400) return;
  const n = s.multishot;
  for (let k = 0; k < n && G.bullets.length < 1400; k++) {
    const a = aim + (n > 1 ? (k - (n - 1) / 2) * s.spread : 0) + rand(-0.025, 0.025);
    let dmg = s.dmg * dmgMult;
    const crit = RNG() < s.crit;
    if (crit) dmg *= s.critMult;
    G.bullets.push({
      x: x + Math.cos(a) * 12, y: y + Math.sin(a) * 12, vx: Math.cos(a) * s.bspeed, vy: Math.sin(a) * s.bspeed,
      life: s.range, dmg, crit, pierce: s.pierce, bounce: s.bounce, hits: [], echo: isEcho, r: s.bsize,
      color: color || G.core.color,
    });
  }
  if (!isEcho) Sound.sfx.shoot();
}

function healPlayer(n) {
  if (!G) return;
  const p = G.player;
  const before = p.hp;
  p.hp = Math.min(G.stats.maxHp, p.hp + n);
  if (p.hp > before) text(p.x, p.y - 24, `+${p.hp - before} ♥`, '#ff6b8b');
}

function hurtPlayer() {
  const p = G.player;
  if (p.inv > 0 || p.dashT > 0 || G.winTimer > 0 || G.state !== 'play') return;
  p.hp -= 1;
  p.inv = 1.15;
  G.hurtFlash = 0.35;
  shake(14);
  G.hitstop = 0.07;
  Sound.sfx.hurt();
  burst(p.x, p.y, '#ff4f6b', 24, 260);
  // 仁慈：清除身边敌弹
  for (const b of G.ebullets) if (dist2(b.x, b.y, p.x, p.y) < 130 * 130) b.dead = true;
  if (p.hp <= 0) gameOver();
}

// ---------- 回声 ----------
function updateEchoes() {
  const s = G.stats, p = G.player;
  const f = Math.min(G.loopFrame, LOOP_FRAMES - 1) * 3;
  const rr = s.resRadius * s.resRadius;
  for (const e of G.echoes) {
    e.x = e.rec[f]; e.y = e.rec[f + 1];
    const ra = e.rec[f + 2];
    if (e.spawnT > 0) { e.aim = ra; e.spawnT -= DT; continue; }
    // 回声保持录制时的瞄准意图，但会修正到 40° 锥形范围内最近的敌人
    if (G.frame % 4 === (e.id & 3)) {
      let best = null, bd = 520 * 520;
      for (const en of G.enemies) {
        if (en.dead || en.spawnT > 0) continue;
        const d = dist2(e.x, e.y, en.x, en.y);
        if (d < bd && Math.abs(angDiff(ra, Math.atan2(en.y - e.y, en.x - e.x))) < 0.7) { bd = d; best = en; }
      }
      e.lock = best;
    }
    if (e.lock && !e.lock.dead) {
      const ta = Math.atan2(e.lock.y - e.y, e.lock.x - e.x);
      e.aim = Math.abs(angDiff(ra, ta)) < 0.75 ? ta : ra;
    } else e.aim = ra;
    if (e.flash > 0) e.flash -= DT;
    const resonant = dist2(p.x, p.y, e.x, e.y) < rr;
    const mult = (resonant ? 1 + s.resBonus : 1) * (G.surge > 0 ? 1.3 : 1);
    e.res = resonant;
    e.fireCd -= DT * mult;
    let n = 0;
    while (e.fireCd <= 0 && n++ < 4) { fire(e.x, e.y, e.aim, mult * s.echoDmg, true, e.color); e.fireCd += 1 / s.fireRate; }
    if (s.mines) {
      e.mineCd -= DT;
      if (e.mineCd <= 0) {
        e.mineCd = Math.max(1.1, 3.2 - 0.7 * s.mines);
        G.mines.push({ x: e.x, y: e.y, arm: 0.5, life: 10, color: e.color });
        if (G.mines.length > 40) G.mines.shift();
      }
    }
  }
}

function updateOrbitals() {
  const s = G.stats;
  if (!s.orbitals) return;
  const owners = [{ x: G.player.x, y: G.player.y, m: 1, pl: true }];
  for (const e of G.echoes) if (e.spawnT <= 0) owners.push({ x: e.x, y: e.y, m: s.echoDmg, pl: false });
  const n = s.orbitals;
  for (const o of owners) {
    for (let k = 0; k < n; k++) {
      const a = G.time * 3.4 + k * TAU / n;
      const ox = o.x + Math.cos(a) * 48, oy = o.y + Math.sin(a) * 48;
      for (const e of G.enemies) {
        if (e.dead || e.orbCd > 0 || e.spawnT > 0) continue;
        if (dist2(ox, oy, e.x, e.y) < (e.r + 9) ** 2) {
          e.orbCd = 0.22;
          damageEnemy(e, s.dmg * 1.3 * o.m, { kx: Math.cos(a + Math.PI / 2) * 120, ky: Math.sin(a + Math.PI / 2) * 120 });
        }
      }
      if (o.pl) for (const b of G.ebullets) if (!b.dead && dist2(ox, oy, b.x, b.y) < 14 * 14) { b.dead = true; burst(b.x, b.y, '#ffffff', 4, 80); }
    }
  }
}

// ---------- 子弹 ----------
function updateBullets() {
  const s = G.stats;
  const bl = G.bullets;
  for (let i = bl.length - 1; i >= 0; i--) {
    const b = bl[i];
    if (s.homing && G.enemies.length) {
      let best = null, bd = (200 + 40 * s.homing) ** 2;
      for (const e of G.enemies) {
        if (e.dead || e.spawnT > 0 || b.hits.includes(e.id)) continue;
        const d = dist2(b.x, b.y, e.x, e.y);
        if (d < bd) { bd = d; best = e; }
      }
      if (best) {
        const a = Math.atan2(b.vy, b.vx);
        const ta = Math.atan2(best.y - b.y, best.x - b.x);
        const na = a + clamp(angDiff(a, ta), -1, 1) * (2.5 + 2 * s.homing) * DT;
        const sp = Math.hypot(b.vx, b.vy);
        b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
      }
    }
    const ox = b.x, oy = b.y;
    b.x += b.vx * DT; b.y += b.vy * DT;
    b.life -= DT;
    let dead = b.life <= 0;
    // 边界
    if (b.x < AR.x0 || b.x > AR.x1 || b.y < AR.y0 || b.y > AR.y1) {
      if (b.bounce > 0) {
        b.bounce--;
        if (b.x < AR.x0 || b.x > AR.x1) b.vx = -b.vx;
        if (b.y < AR.y0 || b.y > AR.y1) b.vy = -b.vy;
        b.x = clamp(b.x, AR.x0, AR.x1); b.y = clamp(b.y, AR.y0, AR.y1);
        b.life = Math.max(b.life, s.range * 0.6);
        b.hits.length = 0;
      } else { dead = true; spark(b.x, b.y, b.color, 3); }
    }
    if (!dead) {
      for (const e of G.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        const rr = e.r + b.r;
        if (b.hits.includes(e.id)) continue;
        if (segDist2(e.x, e.y, ox, oy, b.x, b.y) < rr * rr) {
          b.hits.push(e.id);
          damageEnemy(e, b.dmg, { crit: b.crit, kx: b.vx * 0.12, ky: b.vy * 0.12 });
          if (s.chain && RNG() < 0.12 * s.chain) chainZap(e, b.dmg * 0.8);
          if (b.pierce > 0) b.pierce--;
          else { dead = true; break; }
        }
      }
    }
    if (dead) { bl[i] = bl[bl.length - 1]; bl.pop(); }
  }
}

function chainZap(from, dmg) {
  let cur = from;
  const hit = [from.id];
  const pts = [[from.x, from.y]];
  for (let j = 0; j < 3; j++) {
    let best = null, bd = 180 * 180;
    for (const e of G.enemies) {
      if (e.dead || hit.includes(e.id) || e.spawnT > 0) continue;
      const d = dist2(cur.x, cur.y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) break;
    hit.push(best.id); pts.push([best.x, best.y]);
    damageEnemy(best, dmg, {});
    cur = best;
  }
  if (pts.length > 1) { G.bolts.push({ pts, life: 0.15 }); Sound.sfx.zap(); }
}

// ---------- 敌人 ----------
function damageEnemy(e, dmg, o) {
  if (e.dead) return;
  e.hp -= dmg;
  e.flash = 0.07;
  if (!e.boss && e.type !== 'brute' && o.kx != null) { e.vx += o.kx * 0.5; e.vy += o.ky * 0.5; }
  if (o.crit) { text(e.x + vr(-8, 8), e.y - e.r - 6, Math.round(dmg * 10) / 10 + '!', '#ffcc4d', 0.5); }
  Sound.sfx.hit();
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  const s = G.stats;
  if (e.boss) { bossDefeated(e); return; }
  const def = ENEMY[e.type];
  G.kills++;
  G.score += def.score * (e.elite ? 3 : 1) * (1 + 0.25 * G.entropy) * (1 + G.loop * 0.05);
  // 掉落
  let val = def.shards * (e.elite ? 4 : 1);
  const pieces = Math.min(5, val);
  for (let k = 0; k < pieces; k++) {
    const v = Math.ceil(val / (pieces - k)); val -= v;
    const a = rand(0, TAU), sp = rand(40, 140);
    G.pickups.push({ kind: 'shard', x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, v, t: 0 });
  }
  if (e.type !== 'mini' && G.player.hp < s.maxHp && RNG() < (e.elite ? 0.25 : 0.022)) {
    G.pickups.push({ kind: 'heart', x: e.x, y: e.y, vx: 0, vy: 0, v: 1, t: 0 });
  }
  burst(e.x, e.y, e.color, e.r > 18 ? 26 : 14, e.r > 18 ? 260 : 190);
  Sound.sfx.kill();
  if (e.r > 18) { shake(6); Sound.sfx.boom(); }
  if (e.type === 'splitter') {
    for (let k = 0; k < 3 && G.enemies.length < 120; k++) {
      const m = spawnEnemy('mini', e.x + rand(-10, 10), e.y + rand(-10, 10), false);
      const a = k * TAU / 3 + rand(0, 1);
      m.vx = Math.cos(a) * 220; m.vy = Math.sin(a) * 220; m.spawnT = 0;
    }
  }
  if (s.volatile) {
    G.explosions.push({ x: e.x, y: e.y, r: 55 + 18 * s.volatile, dmg: s.dmg * (1.2 + 0.7 * s.volatile), color: '#ff9a3d', delay: 0.06 });
  }
  if (s.leech) {
    G.leechCount++;
    if (G.leechCount >= LEECH_N[Math.min(3, s.leech)]) { G.leechCount = 0; healPlayer(1); }
  }
}

function bossDefeated(e) {
  G.bossKills++;
  G.boss = null;
  G.score += 3000 * (1 + 0.5 * G.entropy) * (G.loop / 5);
  for (let k = 0; k < 4; k++) burst(e.x + rand(-30, 30), e.y + rand(-30, 30), e.color, 40, 420);
  ringFx(e.x, e.y, 700, e.color, 1.0);
  shake(30); G.flash = 0.5; G.hitstop = 0.25;
  Sound.sfx.big(); Sound.sfx.win();
  for (let k = 0; k < 24; k++) {
    const a = rand(0, TAU), sp = rand(80, 320);
    G.pickups.push({ kind: 'shard', x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, v: 3, t: 0 });
  }
  G.pickups.push({ kind: 'heart', x: e.x, y: e.y, vx: 0, vy: 0, v: 2, t: 0 });
  // 清场
  for (const b of G.ebullets) b.dead = true;
  for (const en of G.enemies) if (!en.dead && en !== e) { en.dead = true; burst(en.x, en.y, en.color, 8, 150); }
  G.bossReward = true;
  G.warns.length = 0; G.planIdx = G.plan.length;
  healPlayer(1);
  G.banner = { text: '首领已击破', sub: `${e.name} 被抹除于时间之外`, t: 3, color: e.color, big: true };
  if (e.def.id === 'clock' && !G.endless && G.bossKills === BOSSES.length) {
    // Bank all remaining loot before freezing the victory scene.
    for (const o of G.pickups) if (o.kind === 'shard') { G.shards += o.v; G.totalShards += o.v; }
    G.pickups.length = 0;
    G.winTimer = 2.1;
  }
}

function eraseEcho(echo, by) {
  const i = G.echoes.indexOf(echo);
  if (i < 0) return;
  G.echoes.splice(i, 1);
  G.echoesLost++;
  burst(echo.x, echo.y, echo.color, 30, 300);
  ringFx(echo.x, echo.y, 120, '#ffffff', 0.4);
  text(echo.x, echo.y - 26, '回声被抹除', '#ff6b6b', 1.2);
  Sound.sfx.erase();
  shake(6);
}

function nearestEcho(x, y) {
  let best = null, bd = 1e12;
  for (const e of G.echoes) {
    if (e.spawnT > 0) continue;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function enemyShoot(x, y, a, sp, color, r) {
  if (G.ebullets.length >= 320) return;
  G.ebullets.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: r || 6, life: 7, color: color || '#ff5a3d' });
}

function updateEnemies() {
  const p = G.player, s = G.stats;
  const frozen = G.freeze > 0;
  const stR = s.stasis ? (130 + 35 * s.stasis) : 0;
  const en = G.enemies;
  for (const e of en) {
    if (G.state !== 'play' || G.winTimer > 0) break;
    if (e.dead) continue;
    if (e.flash > 0) e.flash -= DT;
    if (e.orbCd > 0) e.orbCd -= DT;
    if (e.spawnT > 0) { e.spawnT -= DT; continue; }
    if (frozen) continue;
    let slow = 1;
    if (stR && dist2(e.x, e.y, p.x, p.y) < stR * stR) slow = e.boss ? 0.8 : 0.55;
    const dt = DT * slow;
    e.t += dt;
    const dx = p.x - e.x, dy = p.y - e.y;
    const dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl, uy = dy / dl;
    switch (e.type) {
      case 'mite': case 'mini': {
        const wob = Math.sin(e.t * 3 + e.id) * 0.4;
        const tx = (ux * Math.cos(wob) - uy * Math.sin(wob)) * e.spd;
        const ty = (uy * Math.cos(wob) + ux * Math.sin(wob)) * e.spd;
        e.vx = lerp(e.vx, tx, 0.06); e.vy = lerp(e.vy, ty, 0.06);
        e.ang += dt * 3;
        break;
      }
      case 'splitter': {
        e.vx = lerp(e.vx, ux * e.spd, 0.04); e.vy = lerp(e.vy, uy * e.spd, 0.04);
        e.ang += dt * 1.2;
        break;
      }
      case 'dart': {
        // st 0 瞄准 → 1 冲锋 → 2 休息
        if (e.st === 0) {
          e.ang = Math.atan2(dy, dx);
          e.vx *= 0.9; e.vy *= 0.9;
          if (e.t > 0.85) { e.st = 1; e.t = 0; e.dx = Math.cos(e.ang); e.dy = Math.sin(e.ang); }
        } else if (e.st === 1) {
          const sp = 560 * (e.spd / 60);
          e.vx = e.dx * sp; e.vy = e.dy * sp;
          if (e.t > 0.5) { e.st = 2; e.t = 0; }
        } else {
          e.vx *= 0.88; e.vy *= 0.88;
          if (e.t > 0.45) { e.st = 0; e.t = 0; }
        }
        break;
      }
      case 'spitter': {
        const want = 270;
        const sgn = dl > want + 30 ? 1 : dl < want - 30 ? -1 : 0;
        const strafe = Math.sin(e.id) > 0 ? 1 : -1;
        e.vx = lerp(e.vx, (ux * sgn - uy * strafe * 0.6) * e.spd, 0.05);
        e.vy = lerp(e.vy, (uy * sgn + ux * strafe * 0.6) * e.spd, 0.05);
        e.cd -= dt;
        e.ang = Math.atan2(dy, dx);
        if (e.cd <= 0) {
          e.cd = e.elite ? 1.4 : 2.3;
          const a = Math.atan2(dy, dx);
          if (e.elite) { for (let k = -1; k <= 1; k++) enemyShoot(e.x, e.y, a + k * 0.25, 200, '#7dff9d'); }
          else enemyShoot(e.x, e.y, a, 210, '#7dff9d');
        }
        break;
      }
      case 'eraser': {
        const tgt = nearestEcho(e.x, e.y);
        e.tgt = tgt;
        let tx = p.x, ty = p.y;
        if (tgt) { tx = tgt.x; ty = tgt.y; }
        const ddx = tx - e.x, ddy = ty - e.y, dd = Math.hypot(ddx, ddy) || 1;
        e.vx = lerp(e.vx, ddx / dd * e.spd, 0.07); e.vy = lerp(e.vy, ddy / dd * e.spd, 0.07);
        e.ang += dt * 6;
        if (tgt && dd < e.r + 12) {
          e.eraseHold = (e.eraseTarget === tgt.id ? e.eraseHold || 0 : 0) + dt;
          e.eraseTarget = tgt.id;
          if (e.eraseHold >= 0.22 + s.echoGuard) { eraseEcho(tgt, e); e.hp = 0; e.dead = true; burst(e.x, e.y, '#ffffff', 16, 200); }
        } else { e.eraseHold = 0; e.eraseTarget = null; }
        break;
      }
      case 'brute': {
        if (e.st === 0) {
          e.vx = lerp(e.vx, ux * e.spd, 0.03); e.vy = lerp(e.vy, uy * e.spd, 0.03);
          e.cd -= dt;
          if (e.cd <= 0 && dl < 520) { e.st = 1; e.t = 0; e.ang = Math.atan2(dy, dx); }
        } else if (e.st === 1) {
          e.vx *= 0.85; e.vy *= 0.85;
          if (e.t > 0.85) { e.st = 2; e.t = 0; e.dx = Math.cos(e.ang); e.dy = Math.sin(e.ang); }
        } else {
          e.vx = e.dx * 330; e.vy = e.dy * 330;
          if (e.t > 0.85) { e.st = 0; e.cd = rand(3, 4.5); }
        }
        break;
      }
      case 'pulsar': {
        e.vx = lerp(e.vx, Math.cos(e.t * 0.5 + e.id) * e.spd, 0.02);
        e.vy = lerp(e.vy, Math.sin(e.t * 0.7 + e.id) * e.spd, 0.02);
        e.cd -= dt;
        e.ang += dt * 0.6;
        if (e.cd <= 0) {
          e.cd = 3.2;
          const n = e.elite ? 18 : 12;
          for (let k = 0; k < n; k++) enemyShoot(e.x, e.y, e.ang + k * TAU / n, 140, '#6db6ff');
          ringFx(e.x, e.y, 80, '#4d9dff', 0.3);
        }
        break;
      }
      case 'boss': updateBoss(e, dt, ux, uy, dl); break;
    }
    if (e.dead || G.state !== 'play') continue;
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.x < AR.x0 + e.r) { e.x = AR.x0 + e.r; e.vx = Math.abs(e.vx); }
    if (e.x > AR.x1 - e.r) { e.x = AR.x1 - e.r; e.vx = -Math.abs(e.vx); }
    if (e.y < AR.y0 + e.r) { e.y = AR.y0 + e.r; e.vy = Math.abs(e.vy); }
    if (e.y > AR.y1 - e.r) { e.y = AR.y1 - e.r; e.vy = -Math.abs(e.vy); }
    // 接触伤害
    if (dist2(e.x, e.y, p.x, p.y) < (e.r + p.r - 3) ** 2) hurtPlayer();
  }
  // 分离
  for (let i = 0; i < en.length; i++) {
    const a = en[i];
    if (a.dead || a.boss) continue;
    for (let j = i + 1; j < en.length; j++) {
      const b = en[j];
      if (b.dead || b.boss) continue;
      const rr = a.r + b.r;
      const dx = b.x - a.x; if (dx > rr || dx < -rr) continue;
      const dy = b.y - a.y; if (dy > rr || dy < -rr) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 0.01) {
        const d = Math.sqrt(d2), push = (rr - d) * 0.25;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      }
    }
  }
  // 清理
  for (let i = en.length - 1; i >= 0; i--) if (en[i].dead) en.splice(i, 1);
}

function updateBoss(e, dt, ux, uy, dl) {
  const p = G.player;
  if (e.hp < e.maxHp * 0.5 && e.phase === 1) {
    e.phase = 2;
    text(e.x, e.y - e.r - 20, '第二阶段', e.color, 1.5);
    ringFx(e.x, e.y, 400, e.color, 0.6);
    Sound.sfx.warn();
    shake(10);
  }
  const P2 = e.phase === 2;
  switch (e.bossId) {
    case 'metronome': {
      if (dist2(e.x, e.y, e.tx, e.ty) < 400 || e.t > 4) { e.tx = rand(AR.x0 + 200, AR.x1 - 200); e.ty = rand(AR.y0 + 120, AR.y1 - 200); e.t = 0; }
      const ddx = e.tx - e.x, ddy = e.ty - e.y, dd = Math.hypot(ddx, ddy) || 1;
      e.vx = lerp(e.vx, ddx / dd * 90, 0.03); e.vy = lerp(e.vy, ddy / dd * 90, 0.03);
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = P2 ? 0.85 : 1.1;
        e.beat++;
        const n = P2 ? 16 : 12;
        e.ang += 0.13;
        for (let k = 0; k < n; k++) enemyShoot(e.x, e.y, e.ang + k * TAU / n, 170, '#ff6fb5', 7);
        if (e.beat % 4 === 0) {
          const a = Math.atan2(p.y - e.y, p.x - e.x);
          for (let k = -2; k <= 2; k++) enemyShoot(e.x, e.y, a + k * 0.12, 290, '#ffd0e8', 6);
        }
        ringFx(e.x, e.y, 70, e.color, 0.25);
      }
      if (P2) { e.cd2 -= dt; if (e.cd2 <= 0) { e.cd2 = 6; for (let k = 0; k < 4 && G.enemies.length < 85; k++) spawnEnemy('mite', e.x + rand(-40, 40), e.y + rand(-40, 40)); } }
      break;
    }
    case 'mirror': {
      const tx = AR.x0 + AR.x1 - p.x, ty = AR.y0 + AR.y1 - p.y;
      const ddx = tx - e.x, ddy = ty - e.y, dd = Math.hypot(ddx, ddy);
      const sp = Math.min(dd * 3, P2 ? 330 : 260);
      e.vx = dd > 1 ? ddx / dd * sp : 0; e.vy = dd > 1 ? ddy / dd * sp : 0;
      e.ang = Math.atan2(p.y - e.y, p.x - e.x);
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = P2 ? 0.38 : 0.5;
        if (P2) for (let k = -1; k <= 1; k++) enemyShoot(e.x, e.y, e.ang + k * 0.18, 260, '#9ff8ff', 6);
        else enemyShoot(e.x, e.y, e.ang, 270, '#9ff8ff', 6);
      }
      e.cd2 -= dt;
      if (e.cd2 <= 0) { e.cd2 = P2 ? 4.5 : 6; for (let k = 0; k < 2 && G.enemies.length < 85; k++) spawnEnemy('dart', e.x + rand(-50, 50), e.y + rand(-50, 50)); }
      break;
    }
    case 'devourer': {
      const tgt = nearestEcho(e.x, e.y);
      const tx = tgt ? tgt.x : p.x, ty = tgt ? tgt.y : p.y;
      const ddx = tx - e.x, ddy = ty - e.y, dd = Math.hypot(ddx, ddy) || 1;
      const sp = P2 ? 125 : 90;
      e.vx = lerp(e.vx, ddx / dd * sp, 0.04); e.vy = lerp(e.vy, ddy / dd * sp, 0.04);
      if (tgt && dd < e.r + 14) {
        e.eraseHold = (e.eraseTarget === tgt.id ? e.eraseHold || 0 : 0) + dt; e.eraseTarget = tgt.id;
        if (e.eraseHold >= 0.32 + G.stats.echoGuard) {
          eraseEcho(tgt, e);
          e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.06);
          e.r = Math.min(70, e.r + 4);
          text(e.x, e.y - e.r - 10, '吞噬！', '#b7ff4d', 1);
          e.eraseHold = 0; e.eraseTarget = null;
        }
      } else { e.eraseHold = 0; e.eraseTarget = null; }
      e.cd -= dt;
      e.ang += dt * (P2 ? 2.6 : 2.0);
      if (e.cd <= 0) {
        e.cd = 0.13;
        const arms = P2 ? 3 : 2;
        for (let k = 0; k < arms; k++) enemyShoot(e.x, e.y, e.ang + k * TAU / arms, 150, '#d4ff8a', 6);
      }
      e.cd2 -= dt;
      if (e.cd2 <= 0) { e.cd2 = P2 ? 5 : 7; for (let k = 0; k < 2 && G.enemies.length < 85; k++) spawnEnemy('eraser', e.x + rand(-40, 40), e.y + rand(-40, 40)); }
      break;
    }
    case 'clock': {
      e.vx = lerp(e.vx, (ACX - e.x) * 2, 0.1); e.vy = lerp(e.vy, (ACY - e.y) * 2, 0.1);
      if (P2 && e.hands.length === 2) {
        e.hands.push({ a: e.hands[0].a + Math.PI, w: 0.6, len: 650, warm: 2.0 });
        for (const h of e.hands) h.w *= -1.1;
      }
      for (const h of e.hands) {
        if (h.warm > 0) { h.warm -= dt; continue; }
        h.a += h.w * dt;
        const bx = e.x + Math.cos(h.a) * h.len, by = e.y + Math.sin(h.a) * h.len;
        if (segDist2(p.x, p.y, e.x, e.y, bx, by) < (p.r + 5) ** 2) hurtPlayer();
      }
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = P2 ? 2.2 : 3;
        const n = P2 ? 16 : 11;
        e.ang += 0.3;
        for (let k = 0; k < n; k++) enemyShoot(e.x, e.y, e.ang + k * TAU / n, 150, '#ffe08a', 7);
        Sound.sfx.warn();
      }
      e.cd2 -= dt;
      if (e.cd2 <= 0) { e.cd2 = P2 ? 7 : 9; const [x, y] = spawnPoint(-1); G.warns.push({ x, y, t: 50, max: 50, type: 'pulsar', r: 16 }); }
      break;
    }
  }
}

function updateEBullets() {
  const p = G.player, s = G.stats;
  if (G.freeze > 0) return;
  const stR = s.stasis ? (130 + 35 * s.stasis) : 0;
  const bl = G.ebullets;
  for (let i = bl.length - 1; i >= 0; i--) {
    const b = bl[i];
    let m = 1;
    if (stR && dist2(b.x, b.y, p.x, p.y) < stR * stR) m = 0.5;
    b.x += b.vx * DT * m; b.y += b.vy * DT * m;
    b.life -= DT;
    if (b.x < AR.x0 - 10 || b.x > AR.x1 + 10 || b.y < AR.y0 - 10 || b.y > AR.y1 + 10 || b.life <= 0) b.dead = true;
    if (!b.dead && dist2(b.x, b.y, p.x, p.y) < (b.r + p.r - 4) ** 2) { hurtPlayer(); b.dead = true; }
    if (b.dead) { bl[i] = bl[bl.length - 1]; bl.pop(); }
  }
}

function updatePickups() {
  const p = G.player, s = G.stats;
  const pk = G.pickups;
  for (let i = pk.length - 1; i >= 0; i--) {
    const o = pk[i];
    o.t += DT;
    const d2 = dist2(o.x, o.y, p.x, p.y);
    const mag = o.kind === 'heart' ? 60 : s.magnet;
    if (o.t > 0.3 && d2 < mag * mag) {
      const d = Math.sqrt(d2) || 1;
      const pull = 900 + (mag - d) * 8;
      o.vx = lerp(o.vx, (p.x - o.x) / d * pull, 0.15);
      o.vy = lerp(o.vy, (p.y - o.y) / d * pull, 0.15);
    } else { o.vx *= 0.92; o.vy *= 0.92; }
    o.x += o.vx * DT; o.y += o.vy * DT;
    o.x = clamp(o.x, AR.x0 + 5, AR.x1 - 5); o.y = clamp(o.y, AR.y0 + 5, AR.y1 - 5);
    let got = d2 < 20 * 20;
    if (!got && o.kind === 'shard' && o.t > 0.3) {
      for (const e of G.echoes) if (e.spawnT <= 0 && dist2(o.x, o.y, e.x, e.y) < 26 * 26) { got = true; break; }
    }
    if (got && o.t > 0.15) {
      if (o.kind === 'shard') { G.shards += o.v; G.totalShards += o.v; Sound.sfx.pickup(); }
      else { healPlayer(o.v); Sound.sfx.heart(); }
      pk.splice(i, 1); continue;
    }
    if (o.t > (o.kind === 'heart' ? 12 : 16)) pk.splice(i, 1);
  }
}

function updateMines() {
  const s = G.stats;
  for (let i = G.mines.length - 1; i >= 0; i--) {
    const m = G.mines[i];
    m.life -= DT;
    if (m.arm > 0) { m.arm -= DT; continue; }
    let trig = m.life <= 0;
    if (!trig) for (const e of G.enemies) if (!e.dead && e.spawnT <= 0 && dist2(m.x, m.y, e.x, e.y) < (e.r + 26) ** 2) { trig = true; break; }
    if (trig) {
      G.mines.splice(i, 1);
      G.explosions.push({ x: m.x, y: m.y, r: 75, dmg: s.dmg * (2.5 + 1.2 * s.mines), color: m.color });
    }
  }
}

function processExplosions() {
  const list = G.explosions;
  G.explosions = [];
  for (const x of list) {
    if (x.delay > 0) { x.delay -= DT; G.explosions.push(x); continue; }
    ringFx(x.x, x.y, x.r, x.color, 0.35);
    burst(x.x, x.y, x.color, 12, x.r * 3);
    Sound.sfx.boom();
    for (const e of G.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const d2 = dist2(x.x, x.y, e.x, e.y);
      if (d2 < (x.r + e.r) ** 2) {
        const d = Math.sqrt(d2) || 1;
        const k = x.knock || 0;
        damageEnemy(e, x.dmg, k ? { kx: (e.x - x.x) / d * k, ky: (e.y - x.y) / d * k } : {});
      }
    }
    if (x.clear) for (const b of G.ebullets) if (dist2(b.x, b.y, x.x, x.y) < x.r * x.r) b.dead = true;
  }
}

// ---------- 特效 ----------
function burst(x, y, color, n, sp) {
  n = Math.min(n, Math.max(0, 1400 - G.particles.length));
  for (let i = 0; i < n; i++) {
    const a = vr(0, TAU), v = vr(sp * 0.2, sp);
    const life = vr(0.25, 0.6);
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color, size: vr(1.5, 3.2) });
  }
}
function spark(x, y, color, n) { burst(x, y, color, n, 90); }
function ringFx(x, y, r, color, life) { G.rings.push({ x, y, r, color, life, max: life }); }
function text(x, y, str, color, life = 0.9) { if (G.texts.length < 60) G.texts.push({ x, y, str, color, life, max: life }); }
function shake(v) { if (!Save.data.settings.reducedFx) G.shake = Math.max(G.shake, v * (Save.data.settings.shake ?? 1)); }

function updateFx() {
  const ps = G.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const q = ps[i];
    q.x += q.vx * DT; q.y += q.vy * DT; q.vx *= 0.93; q.vy *= 0.93;
    if ((q.life -= DT) <= 0) { ps[i] = ps[ps.length - 1]; ps.pop(); }
  }
  for (let i = G.rings.length - 1; i >= 0; i--) if ((G.rings[i].life -= DT) <= 0) G.rings.splice(i, 1);
  for (let i = G.bolts.length - 1; i >= 0; i--) if ((G.bolts[i].life -= DT) <= 0) G.bolts.splice(i, 1);
  for (let i = G.texts.length - 1; i >= 0; i--) { const t = G.texts[i]; t.y -= 30 * DT; if ((t.life -= DT) <= 0) G.texts.splice(i, 1); }
  if (G.banner && (G.banner.t -= DT) <= 0) G.banner = null;
  G.shake *= 0.86; if (G.shake < 0.3) G.shake = 0;
  if (G.flash > 0) G.flash -= DT;
  if (G.hurtFlash > 0) G.hurtFlash -= DT;
  if (G.hintT > 0) G.hintT -= DT;
}

// ---------- 升级 ----------
function rollChoices() {
  const n = 3 + (G.lab.choice || 0);
  const pool = UPGRADES.filter(u => (G.upgrades[u.id] || 0) < u.max && (!u.cond || u.cond()));
  const L = G.loop;
  const rw = [RARITY[0].w, RARITY[1].w + L * 0.4, RARITY[2].w + L * 0.5, RARITY[3].w + L * 0.18];
  const out = [];
  for (let k = 0; k < n; k++) {
    let cands = pool.filter(u => !out.includes(u));
    if (G.bossReward && k === 0) { const hi = cands.filter(u => u.r >= 2); if (hi.length) cands = hi; }
    if (!cands.length) break;
    const rarities = [...new Set(cands.map(u => u.r))];
    const r = weighted(rarities, x => rw[x]);
    out.push(pick(cands.filter(u => u.r === r)));
  }
  return out;
}
function openUpgrade() {
  G.state = 'upgrade';
  G.choices = rollChoices();
  if (!G.choices.length) { G.state = 'play'; startLoop(); return; }
  UI.showUpgrade();
}
function applyUpgrade(u, silent) {
  G.upgrades[u.id] = (G.upgrades[u.id] || 0) + 1;
  u.apply(G.stats);
  if (u.id !== 'patch') G.picks.push(u.id);
  if (!silent) Sound.sfx.select();
}
function chooseUpgrade(i) {
  if (!G || G.state !== 'upgrade') return;
  const u = G.choices[i];
  if (!u) return;
  applyUpgrade(u);
  G.bossReward = false;
  G.state = 'play';
  UI.hideAll();
  startLoop();
}
function reroll() {
  if (!G || G.state !== 'upgrade') return false;
  if (G.freeRerolls > 0) G.freeRerolls--;
  else if (G.shards >= G.rerollCost) { G.shards -= G.rerollCost; G.rerollCost += 10; }
  else { Sound.sfx.deny(); return false; }
  G.choices = rollChoices();
  Sound.sfx.select();
  UI.showUpgrade();
  return true;
}

// ---------- 结算 ----------
function runReward() {
  const lab = G.lab;
  const base = G.shards * 0.6 + (G.loop - 1) * 6 + G.bossKills * 35;
  return Math.floor(base * (1 + 0.25 * G.entropy) * (1 + 0.15 * (lab.gain || 0)));
}
function gameOver() {
  if (G.state === 'over') return;
  G.state = 'over';
  burst(G.player.x, G.player.y, G.core.color, 60, 420);
  ringFx(G.player.x, G.player.y, 500, '#ff4f6b', 1);
  Sound.sfx.lose();
  const endedRun = G;
  setTimeout(() => { if (G === endedRun && G.state === 'over') UI.showEnd(false); }, 900);
}

