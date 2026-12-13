'use strict';
// ===== 存档 =====
const Save = {
  key: 'echoloop_save_v1',
  data: null,
  defaults() {
    return {
      shards: 0, unlocked: ['pulse'], lab: {}, bestLoop: 0, bestScore: 0, wins: 0, runs: 0,
      maxEntropy: 0, daily: {}, seenHelp: false, lastCore: 'pulse', lastEntropy: 0,
      settings: { sfx: 0.7, mus: 0.5, shake: 1, autoAim: false },
    };
  },
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(this.key)); } catch (e) { d = null; }
    const def = this.defaults();
    this.data = Object.assign(def, d || {});
    this.data.lab = Object.assign({}, this.data.lab);
    this.data.settings = Object.assign(def.settings, (d && d.settings) || {});
  },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { /* 隐私模式 */ } },
};

// ===== 界面 =====
const $ = (s) => document.querySelector(s);
const UI = {
  current: null,
  sel: { core: 'pulse', entropy: 0 },
  show(id) {
    document.querySelectorAll('.screen').forEach(el => el.classList.toggle('active', el.id === id));
    this.current = id;
    document.body.classList.toggle('in-menu', !!id && !['scr-upgrade', 'scr-pause'].includes(id));
  },
  hideAll() { this.show(null); },

  // ---------- 主菜单 ----------
  menu() {
    G = null;
    const d = Save.data;
    $('#menu-stats').innerHTML =
      `<span>◆ ${d.shards}</span><span>最远循环 ${d.bestLoop || '—'}</span><span>通关 ${d.wins}</span><span>最高熵 ${d.maxEntropy}</span>`;
    const today = todayStr();
    $('#daily-best').textContent = d.daily[today] ? `今日最佳 ${d.daily[today].toLocaleString()}` : '今日尚未挑战';
    this.show('scr-menu');
    Sound.setIntensity(0);
  },

  // ---------- 核心选择 ----------
  select() {
    const d = Save.data;
    this.sel.core = d.unlocked.includes(d.lastCore) ? d.lastCore : 'pulse';
    this.sel.entropy = Math.min(d.lastEntropy || 0, d.maxEntropy);
    this.renderSelect();
    this.show('scr-select');
  },
  renderSelect() {
    const d = Save.data;
    $('#sel-shards').textContent = `◆ ${d.shards}`;
    $('#core-list').innerHTML = CORES.map(c => {
      const owned = d.unlocked.includes(c.id);
      const active = this.sel.core === c.id;
      return `<div class="core ${owned ? '' : 'locked'} ${active ? 'active' : ''}" data-core="${c.id}" style="--c:${c.color}">
        <div class="core-icon"><svg viewBox="-20 -20 40 40"><path d="M15,0 L-8,10 L-4,0 L-8,-10 Z" fill="${owned ? c.color : '#334'}" stroke="#fff" stroke-width="1.2"/></svg></div>
        <div class="core-name">${c.name}</div>
        <div class="core-desc">${c.desc}</div>
        ${owned ? '' : `<button class="btn small buy" data-buy="${c.id}">解锁 ◆ ${c.cost}</button>`}
      </div>`;
    }).join('');
    const ent = [];
    for (let i = 0; i <= 5; i++) {
      const ok = i <= d.maxEntropy;
      ent.push(`<button class="ent ${this.sel.entropy === i ? 'active' : ''} ${ok ? '' : 'locked'}" data-ent="${i}" ${ok ? '' : 'disabled'}>${i}</button>`);
    }
    $('#ent-list').innerHTML = ent.join('');
    $('#ent-desc').textContent = ENTROPY_DESC[this.sel.entropy] + (d.maxEntropy < 5 ? `  （在熵 ${d.maxEntropy} 通关以解锁下一级）` : '');
  },

  // ---------- 时间实验室 ----------
  lab() {
    this.renderLab();
    this.show('scr-lab');
  },
  renderLab() {
    const d = Save.data;
    $('#lab-shards').textContent = `◆ ${d.shards}`;
    $('#lab-list').innerHTML = LAB.map(l => {
      const lv = d.lab[l.id] || 0;
      const maxed = lv >= l.costs.length;
      const cost = maxed ? 0 : l.costs[lv];
      const pips = l.costs.map((_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
      return `<div class="lab-item">
        <div class="lab-icon">${l.icon}</div>
        <div class="lab-main"><div class="lab-name">${l.name} <span class="pips">${pips}</span></div><div class="lab-desc">${l.desc}</div></div>
        ${maxed ? '<div class="maxed">已满级</div>' : `<button class="btn small ${d.shards >= cost ? '' : 'dim'}" data-lab="${l.id}">◆ ${cost}</button>`}
      </div>`;
    }).join('');
  },

  // ---------- 升级 ----------
  showUpgrade() {
    const s = G.stats;
    $('#up-title').textContent = `LOOP ${G.loop - 1} 完成`;
    $('#up-sub').textContent = `新的回声已生成（${G.echoes.length}/${s.echoSlots}）。选择一项强化——它将同时作用于你和所有回声。`;
    $('#up-cards').innerHTML = G.choices.map((u, i) => {
      const st = G.upgrades[u.id] || 0;
      const R = RARITY[u.r];
      return `<div class="card" data-pick="${i}" style="--rc:${R.color}">
        <div class="card-key">${i + 1}</div>
        <div class="card-rarity">${R.name}</div>
        <div class="card-icon">${u.icon}</div>
        <div class="card-name">${u.name}</div>
        <div class="card-desc">${upgDesc(u, st)}</div>
        <div class="card-lv">${u.max < 99 ? `Lv ${st} → ${st + 1} / ${u.max}` : ''}</div>
      </div>`;
    }).join('');
    const free = G.freeRerolls > 0;
    const rb = $('#btn-reroll');
    rb.textContent = free ? `重掷（免费 ×${G.freeRerolls}）[R]` : `重掷 ◆ ${G.rerollCost} [R]`;
    rb.classList.toggle('dim', !free && G.shards < G.rerollCost);
    $('#up-shards').textContent = `◆ ${G.shards}`;
    $('#up-build').innerHTML = buildIcons();
    this.show('scr-upgrade');
  },

  // ---------- 暂停 ----------
  pause() {
    if (!G || G.state !== 'play') return;
    G.state = 'paused';
    $('#pause-build').innerHTML = buildIcons() || '<span class="muted">尚无强化</span>';
    $('#pause-stats').innerHTML = statLines();
    this.show('scr-pause');
  },
  resume() {
    if (!G || G.state !== 'paused') return;
    G.state = 'play';
    this.hideAll();
  },

  // ---------- 结算 ----------
  showEnd(win) {
    const d = Save.data;
    const reward = runReward();
    const reached = win ? FINAL_LOOP : G.loop;
    const notes = [];
    if (!G.rewarded) {
      G.rewarded = true;
      d.shards += reward;
      d.runs++;
      if (reached > d.bestLoop) { d.bestLoop = reached; notes.push('新的最远循环！'); }
      if (G.score > d.bestScore) { d.bestScore = Math.floor(G.score); notes.push('新的最高分！'); }
      if (win && !G.endless) {
        d.wins++;
        if (G.entropy >= d.maxEntropy && d.maxEntropy < 5) { d.maxEntropy = G.entropy + 1; notes.push(`解锁 熵 ${d.maxEntropy}！`); }
      }
      if (G.daily) {
        const t = todayStr();
        if (!d.daily[t] || G.score > d.daily[t]) { d.daily[t] = Math.floor(G.score); notes.push('刷新今日挑战纪录！'); }
      }
      Save.save();
    }
    $('#end-title').textContent = win ? '时间闭环已完成' : '循环终止';
    $('#end-title').className = win ? 'win' : 'lose';
    $('#end-sub').textContent = win ? '终末钟停摆。你和你所有的过去，一同走出了这个循环。' : `你在第 ${G.loop} 次循环中消散。但回声不会被遗忘。`;
    $('#end-stats').innerHTML = `
      <div><b>${G.endless ? G.loop : reached}</b><span>循环</span></div>
      <div><b>${Math.floor(G.score).toLocaleString()}</b><span>分数</span></div>
      <div><b>${G.kills}</b><span>击杀</span></div>
      <div><b>${G.bossKills}</b><span>首领</span></div>
      <div><b>${G.echoesMade}</b><span>回声生成</span></div>
      <div><b>${G.echoesLost}</b><span>回声被抹除</span></div>`;
    $('#end-reward').innerHTML = `获得时间碎片 <b>◆ ${reward}</b>` + (notes.length ? `<div class="notes">${notes.join(' · ')}</div>` : '');
    $('#end-build').innerHTML = buildIcons();
    $('#btn-endless').style.display = win && !G.endless ? '' : 'none';
    this.show('scr-end');
  },

  settings(from) {
    this.settingsFrom = from || 'scr-menu';
    const s = Save.data.settings;
    $('#set-sfx').value = s.sfx; $('#set-mus').value = s.mus; $('#set-shake').value = s.shake;
    $('#set-auto').checked = !!s.autoAim;
    this.show('scr-settings');
  },
};

function buildIcons() {
  if (!G) return '';
  return Object.entries(G.upgrades).filter(([id]) => id !== 'patch').map(([id, n]) => {
    const u = UPG[id];
    return `<span class="bi" style="--rc:${RARITY[u.r].color}" title="${u.name}">${u.icon}${n > 1 ? `<sub>${n}</sub>` : ''}</span>`;
  }).join('');
}
function statLines() {
  const s = G.stats;
  const rows = [
    ['伤害', s.dmg.toFixed(2)], ['射速', s.fireRate.toFixed(1) + '/s'], ['弹数', s.multishot],
    ['穿透', s.pierce], ['暴击', Math.round(s.crit * 100) + '%'], ['移速', Math.round(s.speed)],
    ['回声上限', s.echoSlots], ['回声伤害', Math.round(s.echoDmg * 100) + '%'], ['共振半径', Math.round(s.resRadius)],
  ];
  return rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
}

function startRun(opts) {
  Sound.init();
  Sound.startMusic();
  newRun(opts);
  UI.hideAll();
  if (!Save.data.seenHelp) { Save.data.seenHelp = true; Save.save(); }
}

// ---------- 事件绑定 ----------
function bindUI() {
  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-act],[data-core],[data-buy],[data-ent],[data-lab],[data-pick]');
    if (!t) return;
    Sound.init();
    const d = Save.data;
    if (t.dataset.buy) {
      ev.stopPropagation();
      const c = CORES.find(x => x.id === t.dataset.buy);
      if (d.shards >= c.cost) { d.shards -= c.cost; d.unlocked.push(c.id); UI.sel.core = c.id; Save.save(); Sound.sfx.win(); }
      else Sound.sfx.deny();
      UI.renderSelect(); return;
    }
    if (t.dataset.core) {
      if (d.unlocked.includes(t.dataset.core)) { UI.sel.core = t.dataset.core; Sound.sfx.select(); UI.renderSelect(); }
      return;
    }
    if (t.dataset.ent) { UI.sel.entropy = +t.dataset.ent; Sound.sfx.select(); UI.renderSelect(); return; }
    if (t.dataset.lab) {
      const l = LAB.find(x => x.id === t.dataset.lab);
      const lv = d.lab[l.id] || 0;
      if (lv < l.costs.length && d.shards >= l.costs[lv]) { d.shards -= l.costs[lv]; d.lab[l.id] = lv + 1; Save.save(); Sound.sfx.win(); }
      else Sound.sfx.deny();
      UI.renderLab(); return;
    }
    if (t.dataset.pick) { chooseUpgrade(+t.dataset.pick); return; }
    switch (t.dataset.act) {
      case 'play': if (!d.seenHelp) { UI.helpNext = 'select'; UI.show('scr-help'); } else UI.select(); Sound.sfx.select(); break;
      case 'start':
        d.lastCore = UI.sel.core; d.lastEntropy = UI.sel.entropy; Save.save();
        startRun({ core: UI.sel.core, entropy: UI.sel.entropy }); break;
      case 'daily':
        startRun({ core: 'pulse', entropy: 1, daily: true, seed: hashStr('echoloop-' + todayStr()) }); break;
      case 'lab': UI.lab(); Sound.sfx.select(); break;
      case 'help': UI.helpNext = 'menu'; UI.show('scr-help'); Sound.sfx.select(); break;
      case 'help-ok': Save.data.seenHelp = true; Save.save(); UI.helpNext === 'select' ? UI.select() : UI.menu(); break;
      case 'settings': UI.settings('scr-menu'); break;
      case 'settings-pause': UI.settings('scr-pause'); break;
      case 'settings-back': UI.settingsFrom === 'scr-pause' ? UI.show('scr-pause') : UI.menu(); break;
      case 'back': UI.menu(); Sound.sfx.select(); break;
      case 'resume': UI.resume(); break;
      case 'quit': if (G && G.state !== 'over' && G.state !== 'win') { G.state = 'over'; UI.showEnd(false); } else UI.menu(); break;
      case 'reroll': reroll(); break;
      case 'again': startRun(G ? { core: G.opts.core, entropy: G.opts.entropy, daily: G.opts.daily, seed: G.opts.daily ? G.opts.seed : undefined } : { core: 'pulse' }); break;
      case 'menu': UI.menu(); break;
      case 'endless': G.endless = true; G.state = 'play'; G.winTimer = -1; UI.hideAll(); G.banner = { text: '无尽循环', sub: '时间不再有尽头', t: 2.5, color: '#ff7ad9', big: true }; break;
      case 'reset':
        if (confirmReset()) { localStorage.removeItem(Save.key); Save.load(); applySettings(); UI.menu(); }
        break;
    }
  });
  document.addEventListener('mouseover', (ev) => { if (ev.target.closest('.btn,.card,.core')) Sound.sfx.hover(); });
  ['set-sfx', 'set-mus', 'set-shake'].forEach(id => $('#' + id).addEventListener('input', (e) => {
    const k = { 'set-sfx': 'sfx', 'set-mus': 'mus', 'set-shake': 'shake' }[id];
    Save.data.settings[k] = +e.target.value; applySettings(); Save.save();
  }));
  $('#set-auto').addEventListener('change', e => { Save.data.settings.autoAim = e.target.checked; Save.save(); });
}
let resetArmed = 0;
function confirmReset() {
  const b = $('#btn-reset');
  if (Date.now() - resetArmed < 3000) { b.textContent = '清除存档'; return true; }
  resetArmed = Date.now(); b.textContent = '再点一次确认清除';
  setTimeout(() => { b.textContent = '清除存档'; }, 3000);
  return false;
}
function applySettings() {
  const s = Save.data.settings;
  Sound.setVolumes(s.sfx, s.mus);
}
