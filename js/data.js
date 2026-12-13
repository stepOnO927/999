'use strict';
// ===== 数据：稀有度 / 升级 / 核心 / 敌人 / 首领 / 实验室 =====
const RARITY = [
  { name: '普通', color: '#8fd3ff', w: 62 },
  { name: '稀有', color: '#5dff9d', w: 26 },
  { name: '史诗', color: '#c77dff', w: 9 },
  { name: '传说', color: '#ffcc4d', w: 3 },
];

function baseStats() {
  return {
    dmg: 1, fireRate: 5, bspeed: 580, range: 0.85, multishot: 1, spread: 0.14, bsize: 4,
    pierce: 0, bounce: 0, crit: 0.05, critMult: 2,
    maxHp: 6, speed: 245, magnet: 105, syncRate: 1, echoGuard: 0,
    resRadius: 90, resBonus: 0.2, echoSlots: 3, echoDmg: 0.7,
    dashCd: 1.5, orbitals: 0, leech: 0, chain: 0, volatile: 0, homing: 0,
    mines: 0, stasis: 0, paradox: 0, chrono: 0, mirror: 0,
  };
}

const LEECH_N = [0, 40, 30, 22];

const UPGRADES = [
  // ---- 普通 ----
  { id: 'dmg', name: '过载核心', icon: '✦', r: 0, max: 8, desc: '伤害 +20%', apply: s => { s.dmg *= 1.2; } },
  { id: 'rate', name: '速射回路', icon: '≫', r: 0, max: 8, desc: '射速 +15%', apply: s => { s.fireRate *= 1.15; } },
  { id: 'vel', name: '加速弹道', icon: '➶', r: 0, max: 5, desc: '弹速 +20%，射程 +15%', apply: s => { s.bspeed *= 1.2; s.range *= 1.15; } },
  { id: 'hp', name: '强化外壳', icon: '⬢', r: 0, max: 5, desc: '最大生命 +1，并回复 1 点', apply: s => { s.maxHp += 1; healPlayer(1); } },
  { id: 'spd', name: '推进器', icon: '➤', r: 0, max: 4, desc: '移动速度 +10%', apply: s => { s.speed *= 1.1; } },
  { id: 'mag', name: '引力磁场', icon: '◎', r: 0, max: 4, desc: '碎片拾取范围 +50%', apply: s => { s.magnet *= 1.5; } },
  { id: 'res', name: '共振透镜', icon: '⌬', r: 0, max: 4, desc: '共振半径 +30%，每层共振加成 +8%', apply: s => { s.resRadius *= 1.3; s.resBonus += 0.08; } },
  { id: 'sync', name: '同步电容', icon: '⟐', r: 0, max: 3, desc: '靠近回声时同步能量积累速度 +35%', apply: s => { s.syncRate *= 1.35; } },
  { id: 'patch', name: '紧急修补', icon: '✚', r: 0, max: Infinity, desc: '立即回复 2 点生命', apply: () => healPlayer(2), cond: () => G.player.hp < G.stats.maxHp },
  // ---- 稀有 ----
  { id: 'multi', name: '分裂弹', icon: '⋔', r: 1, max: 5, desc: '每次射击 +1 发子弹（单发伤害 -8%）', apply: s => { s.multishot += 1; s.dmg *= 0.92; } },
  { id: 'pierce', name: '相位穿透', icon: '⇥', r: 1, max: 4, desc: '子弹额外穿透 1 个敌人', apply: s => { s.pierce += 1; } },
  { id: 'bounce', name: '折射镜面', icon: '⟲', r: 1, max: 3, desc: '子弹可在边界额外反弹 1 次', apply: s => { s.bounce += 1; } },
  { id: 'crit', name: '奇点瞄准', icon: '✸', r: 1, max: 5, desc: '暴击率 +10%，暴击伤害 +25%', apply: s => { s.crit += 0.1; s.critMult += 0.25; } },
  { id: 'slot', name: '回声槽', icon: '◫', r: 1, max: 4, desc: '回声上限 +1', apply: s => { s.echoSlots += 1; } },
  { id: 'eamp', name: '回声增幅', icon: '◈', r: 1, max: 5, desc: '回声伤害 +25%', apply: s => { s.echoDmg += 0.25; } },
  { id: 'dash', name: '瞬移引擎', icon: '⤳', r: 1, max: 3, desc: '冲刺冷却 -25%', apply: s => { s.dashCd *= 0.75; } },
  { id: 'orb', name: '轨道碎片', icon: '❂', r: 1, max: 4, desc: '你和每个回声获得 1 枚环绕碎片（可格挡敌弹）', apply: s => { s.orbitals += 1; } },
  { id: 'leech', name: '熵汲取', icon: '♥', r: 1, max: 3, desc: n => `每击杀 ${LEECH_N[Math.min(3, n + 1)]} 个敌人回复 1 点生命`, apply: s => { s.leech += 1; } },
  // ---- 史诗 ----
  { id: 'chain', name: '连锁电弧', icon: 'ϟ', r: 2, max: 3, desc: '命中时 +12% 几率释放跳跃 3 次的闪电', apply: s => { s.chain += 1; } },
  { id: 'volatile', name: '不稳定核', icon: '✺', r: 2, max: 3, desc: '敌人死亡时爆炸，伤害周围敌人', apply: s => { s.volatile += 1; } },
  { id: 'homing', name: '追踪算法', icon: '⌖', r: 2, max: 3, desc: '子弹会转向附近的敌人', apply: s => { s.homing += 1; } },
  { id: 'mines', name: '残影地雷', icon: '⊛', r: 2, max: 3, desc: '回声沿途周期性留下地雷', apply: s => { s.mines += 1; } },
  { id: 'stasis', name: '时滞力场', icon: '❄', r: 2, max: 3, desc: '你周围的敌人和敌方子弹减速', apply: s => { s.stasis += 1; } },
  { id: 'paradox', name: '悖论冲击', icon: '⊗', r: 2, max: 3, desc: '穿过自己的回声时释放冲击波，清除敌弹', apply: s => { s.paradox += 1; } },
  // ---- 传说 ----
  { id: 'guardian', name: '回声护盾', icon: '⛨', r: 2, max: 2, desc: '抹除者或吞噬者必须额外接触回声 0.5 秒，争取救援时间', apply: s => { s.echoGuard += 0.5; } },
  { id: 'infinite', name: '无限回响', icon: '∞', r: 3, max: 1, desc: '回声上限 +2，回声伤害 +30%', apply: s => { s.echoSlots += 2; s.echoDmg += 0.3; } },
  { id: 'chrono', name: '时停', icon: '⧗', r: 3, max: 2, desc: n => `冲刺时冻结所有敌人和敌弹 ${((n + 1) * 0.8).toFixed(1)} 秒`, apply: s => { s.chrono += 1; } },
  { id: 'mirror', name: '镜像回声', icon: '⇋', r: 3, max: 1, desc: '每次循环额外生成一个左右镜像的回声', apply: s => { s.mirror = 1; } },
  { id: 'overload', name: '临界超载', icon: '⚡', r: 3, max: 1, desc: '伤害 +50%，射速 +30%，最大生命 -2', apply: s => { s.dmg *= 1.5; s.fireRate *= 1.3; s.maxHp -= 2; G.player.hp = Math.min(G.player.hp, s.maxHp); }, cond: () => G.stats.maxHp > 3 },
];
const UPG = Object.fromEntries(UPGRADES.map(u => [u.id, u]));
function upgDesc(u, stacks) { return typeof u.desc === 'function' ? u.desc(stacks) : u.desc; }

const CORES = [
  { id: 'pulse', name: '脉冲', color: '#4df3ff', cost: 0, desc: '均衡的标准核心。稳定、可靠、适合任何构筑。', apply: () => {} },
  { id: 'scatter', name: '散射', color: '#ff7ad9', cost: 150, desc: '每次发射 3 发散弹，近距离爆发极强，射程短。', apply: s => { s.multishot = 3; s.spread = 0.18; s.dmg = 0.9; s.range = 0.6; s.fireRate = 3.8; } },
  { id: 'lancer', name: '长枪', color: '#ffd84d', cost: 250, desc: '射速慢、伤害高，子弹高速并穿透 2 个敌人。', apply: s => { s.fireRate = 2.1; s.dmg = 2.9; s.pierce = 2; s.bspeed = 950; s.range = 0.9; s.bsize = 5; } },
  { id: 'weaver', name: '织梦', color: '#9d7dff', cost: 400, desc: '回声上限 +2、回声伤害 +40%，但自身伤害 -30%。靠“过去的你”取胜。', apply: s => { s.echoSlots += 2; s.echoDmg += 0.4; s.dmg *= 0.7; } },
  { id: 'paradox', name: '悖论', color: '#ff5a5a', cost: 600, desc: '开局拥有【悖论冲击】与【轨道碎片】，最大生命 -2。高风险近身流。', apply: s => { s.maxHp -= 2; }, starts: ['paradox', 'orb'] },
];

const ENTROPY_DESC = [
  '标准难度。每 4 轮结束时，若生命不超过 2 点，额外回复 1 点。',
  '敌人生命 +18%，速度 +5%，数量 +12%。结算碎片 +25%。',
  '再提升，并开始出现精英敌人。结算碎片 +50%。',
  '更多精英，敌人更快。结算碎片 +75%。',
  '真正的考验。结算碎片 +100%。',
  '熵的尽头。结算碎片 +125%。',
];

// 敌人：cost = 生成预算花费，unlock = 首次出现的循环
const ENEMY = {
  mite: { name: '游螨', hp: 3, r: 10, speed: 100, color: '#ff4fa3', cost: 1, unlock: 1, shards: 1, score: 10 },
  dart: { name: '飞镖', hp: 2, r: 10, speed: 60, color: '#ffe14d', cost: 1.6, unlock: 2, shards: 1, score: 15 },
  spitter: { name: '喷吐者', hp: 6, r: 13, speed: 80, color: '#5dff9d', cost: 2.6, unlock: 3, shards: 2, score: 25 },
  splitter: { name: '裂殖体', hp: 10, r: 16, speed: 65, color: '#b77dff', cost: 3, unlock: 4, shards: 2, score: 30 },
  mini: { name: '裂片', hp: 2, r: 7, speed: 135, color: '#d6a8ff', cost: 0, unlock: 999, shards: 0, score: 5 },
  eraser: { name: '抹除者', hp: 6, r: 12, speed: 100, color: '#ffffff', cost: 3.4, unlock: 6, shards: 3, score: 40 },
  brute: { name: '重壳', hp: 34, r: 24, speed: 55, color: '#ff9a3d', cost: 6, unlock: 6, shards: 5, score: 80 },
  pulsar: { name: '脉冲星', hp: 16, r: 16, speed: 35, color: '#4d9dff', cost: 5, unlock: 8, shards: 4, score: 60 },
};

const BOSSES = [
  { id: 'metronome', name: '节拍者', sub: '它按节拍倾泻弹幕', hp: 300, r: 40, color: '#ff4fa3' },
  { id: 'mirror', name: '镜像', sub: '它永远站在你的对面', hp: 430, r: 28, color: '#4df3ff' },
  { id: 'devourer', name: '吞噬者', sub: '它以你的回声为食', hp: 750, r: 42, color: '#b7ff4d' },
  { id: 'clock', name: '终末钟', sub: '时间的指针会切开一切', hp: 1200, r: 48, color: '#ffcc4d' },
];

const LAB = [
  { id: 'hp', name: '加固机体', icon: '⬢', desc: '开局最大生命 +1', costs: [200, 500] },
  { id: 'reroll', name: '预知', icon: '↻', desc: '每局获得 1 次免费重掷', costs: [120, 280, 480] },
  { id: 'gain', name: '碎片萃取', icon: '◆', desc: '结算获得的碎片 +15%', costs: [200, 450, 800] },
  { id: 'slot', name: '回声扩容', icon: '◫', desc: '开局回声上限 +1', costs: [650] },
  { id: 'choice', name: '多重未来', icon: '⧉', desc: '升级时可选卡牌 +1（四选一）', costs: [900] },
];

