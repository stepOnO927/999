'use strict';
// ===== 程序化音频：音效 + 随循环推进的合成器配乐 =====
const Sound = (() => {
  let ctx = null, master, sfxBus, musBus, comp;
  let sfxVol = 0.7, musVol = 0.5;
  let noiseBuf = null;
  const last = {};
  let musicOn = false, nextTime = 0, step = 0, timer = null;
  let intensity = 0; // 0 菜单 ~ 1 激战

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch { return; }
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    master = ctx.createGain(); master.gain.value = 0.9;
    sfxBus = ctx.createGain(); musBus = ctx.createGain();
    sfxBus.connect(comp); musBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyVol();
  }
  function applyVol() {
    if (!ctx) return;
    sfxBus.gain.value = sfxVol;
    musBus.gain.value = musVol * 0.45;
  }
  function setVolumes(s, m) { sfxVol = s; musVol = m; applyVol(); }
  function throttle(n, ms) {
    const now = performance.now();
    if (last[n] && now - last[n] < ms) return false;
    last[n] = now; return true;
  }
  function tone(o) {
    if (!ctx) return;
    const { type = 'sine', f = 440, f2 = null, dur = 0.1, vol = 0.2, attack = 0.004, when = 0, lp = null, bus = sfxBus } = o;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(f, t);
    if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; g.connect(fl); fl.connect(bus); }
    else g.connect(bus);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  function noise(o) {
    if (!ctx) return;
    const { dur = 0.2, vol = 0.2, f = 1000, f2 = null, q = 1, type = 'bandpass', when = 0, bus = sfxBus } = o;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(bus);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  const sfx = {
    shoot() { if (!throttle('shoot', 75)) return; tone({ type: 'square', f: 1100, f2: 520, dur: 0.05, vol: 0.025, lp: 2600 }); },
    hit() { if (!throttle('hit', 45)) return; tone({ type: 'triangle', f: 340, f2: 140, dur: 0.05, vol: 0.06 }); },
    kill() { if (!throttle('kill', 35)) return; noise({ dur: 0.16, vol: 0.12, f: 1400, f2: 240 }); tone({ type: 'sine', f: 240, f2: 70, dur: 0.14, vol: 0.09 }); },
    big() { noise({ dur: 0.5, vol: 0.3, f: 600, f2: 60, type: 'lowpass' }); tone({ type: 'sine', f: 120, f2: 30, dur: 0.5, vol: 0.3 }); },
    pickup() { if (!throttle('pickup', 30)) return; tone({ type: 'sine', f: 1300 + Math.random() * 500, f2: 2100, dur: 0.06, vol: 0.04 }); },
    heart() { [660, 880, 1320].forEach((f, i) => tone({ type: 'triangle', f, dur: 0.15, vol: 0.08, when: i * 0.06 })); },
    dash() { noise({ dur: 0.22, vol: 0.12, f: 3000, f2: 500, type: 'bandpass', q: 0.7 }); },
    hurt() { tone({ type: 'sawtooth', f: 220, f2: 45, dur: 0.4, vol: 0.18, lp: 1400 }); noise({ dur: 0.3, vol: 0.2, f: 800, f2: 100, type: 'lowpass' }); },
    loop() { [0, 4, 7, 12].forEach((s, i) => tone({ type: 'triangle', f: 440 * Math.pow(2, s / 12), dur: 0.35, vol: 0.07, when: i * 0.07 })); },
    echo() { tone({ type: 'sine', f: 300, f2: 1200, dur: 0.5, vol: 0.08 }); tone({ type: 'sine', f: 450, f2: 1800, dur: 0.5, vol: 0.05, when: 0.08 }); },
    erase() { tone({ type: 'square', f: 900, f2: 80, dur: 0.45, vol: 0.08, lp: 2000 }); noise({ dur: 0.35, vol: 0.15, f: 2000, f2: 200 }); },
    boom() { if (!throttle('boom', 60)) return; noise({ dur: 0.3, vol: 0.18, f: 900, f2: 80, type: 'lowpass' }); },
    zap() { if (!throttle('zap', 60)) return; noise({ dur: 0.12, vol: 0.1, f: 4000, f2: 1500, q: 3 }); },
    paradox() { tone({ type: 'sine', f: 90, f2: 400, dur: 0.4, vol: 0.2 }); noise({ dur: 0.4, vol: 0.15, f: 400, f2: 3000 }); },
    warn() { tone({ type: 'square', f: 220, dur: 0.12, vol: 0.06, lp: 900 }); tone({ type: 'square', f: 220, dur: 0.12, vol: 0.06, lp: 900, when: 0.2 }); },
    boss() { tone({ type: 'sawtooth', f: 55, f2: 40, dur: 2.0, vol: 0.25, lp: 400 }); tone({ type: 'sawtooth', f: 82, f2: 60, dur: 2.0, vol: 0.18, lp: 500 }); },
    select() { tone({ type: 'triangle', f: 660, f2: 990, dur: 0.12, vol: 0.08 }); },
    hover() { if (!throttle('hover', 50)) return; tone({ type: 'sine', f: 1400, dur: 0.03, vol: 0.025 }); },
    deny() { tone({ type: 'square', f: 160, dur: 0.15, vol: 0.06, lp: 800 }); },
    win() { [0, 4, 7, 11, 14, 19].forEach((s, i) => tone({ type: 'triangle', f: 330 * Math.pow(2, s / 12), dur: 0.6, vol: 0.08, when: i * 0.12 })); },
    lose() { [7, 3, 0, -5].forEach((s, i) => tone({ type: 'sawtooth', f: 220 * Math.pow(2, s / 12), dur: 0.5, vol: 0.07, lp: 900, when: i * 0.18 })); },
  };

  // ---- 配乐：120 BPM，16 分音符步进；15 秒一循环正好 30 拍 ----
  const STEP = 0.125;
  const prog = [0, -4, 3, -2]; // Am F C G（相对 A）
  const arpPat = [0, 7, 12, 15, 12, 7, 3, 7];
  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    // Background tabs throttle timers. Never replay a backlog of old notes.
    if (nextTime < ctx.currentTime - STEP) { step += Math.floor((ctx.currentTime - nextTime) / STEP); nextTime = ctx.currentTime + 0.025; }
    while (nextTime < ctx.currentTime + 0.12) {
      const s = step % 16, bar = Math.floor(step / 16) % 4;
      const root = 55 * Math.pow(2, prog[bar] / 12);
      const t = nextTime - ctx.currentTime;
      // kick
      if (s % 4 === 0 && intensity > 0.15) tone({ type: 'sine', f: 140, f2: 40, dur: 0.18, vol: 0.35 * Math.min(1, intensity + 0.3), when: t, bus: musBus });
      // bass
      if (s % 2 === 0) tone({ type: 'sawtooth', f: root * (s % 8 === 6 ? 1.5 : 1), dur: 0.2, vol: 0.16, lp: 300 + intensity * 500, when: t, bus: musBus });
      // hat
      if (s % 4 === 2 && intensity > 0.3) noise({ dur: 0.04, vol: 0.05, f: 8000, type: 'highpass', when: t, bus: musBus });
      // arp
      if (intensity > 0.45 || s % 2 === 0) {
        const n = arpPat[s % 8];
        tone({ type: 'square', f: root * 4 * Math.pow(2, n / 12), dur: 0.1, vol: 0.03 + intensity * 0.02, lp: 1200 + intensity * 2200, when: t, bus: musBus });
      }
      // pad
      if (s === 0) {
        [0, 3, 7].forEach(k => tone({ type: 'triangle', f: root * 2 * Math.pow(2, k / 12), dur: 1.9, attack: 0.4, vol: 0.035, lp: 900, when: t, bus: musBus }));
      }
      nextTime += STEP; step++;
    }
  }
  function startMusic() {
    if (!ctx || musicOn) return;
    musicOn = true; nextTime = ctx.currentTime + 0.05; step = 0;
    timer = setInterval(schedule, 25);
  }
  function stopMusic() { musicOn = false; if (timer) clearInterval(timer); timer = null; }
  function setIntensity(v) { intensity = clamp(v, 0, 1); }
  function syncStep(frameInLoop) { if (ctx && musicOn) { /* 循环开始时对齐小节 */ step = Math.floor(frameInLoop / 60 / STEP); } }

  return { init, sfx, startMusic, stopMusic, setIntensity, setVolumes, syncStep, get ready() { return !!ctx; } };
})();

