'use strict';
// ===== 输入 + 主循环 =====
const Input = {
  keys: {}, mx: W / 2, my: H / 2, dashPressed: false, syncPressed: false, touchMode: false,
  stick: { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 },
};

function clearInput() {
  Input.keys = {}; Input.dashPressed = Input.syncPressed = false;
  Object.assign(Input.stick, { active: false, id: null, dx: 0, dy: 0 });
  const stick = document.getElementById('stick'); if (stick) stick.style.display = 'none';
}

function toLogical(cx, cy) {
  const r = canvas.getBoundingClientRect();
  return [(cx - r.left) / VIEW.css, (cy - r.top) / VIEW.css];
}

window.addEventListener('keydown', (e) => {
  if (G?.state !== 'play' && e.target.matches?.('input,button,select') && !['Escape','KeyR'].includes(e.code) && !/^Digit[1-4]$/.test(e.code)) return;
  Input.keys[e.code] = true;
  if (e.repeat) { if (G?.state === 'play' && ['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault(); return; }
  Sound.init();
  if (G?.state === 'play' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (G?.state === 'play' && e.code === 'KeyQ') Input.syncPressed = true;
  if (G && G.state === 'play' && (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight')) Input.dashPressed = true;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (G && G.state === 'play') UI.pause();
    else if (G && G.state === 'paused' && UI.current === 'scr-pause') UI.resume();
  }
  if (G && G.state === 'upgrade') {
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= G.choices.length) chooseUpgrade(n - 1);
    if (e.code === 'KeyR') reroll();
  }
});
window.addEventListener('keyup', (e) => { Input.keys[e.code] = false; });
window.addEventListener('blur', () => { clearInput(); if (G && G.state === 'play') UI.pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearInput(); if (G?.state === 'play') UI.pause(); } });

window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  const [x, y] = toLogical(e.clientX, e.clientY);
  Input.mx = x; Input.my = y;
  if (Input.touchMode && e.movementX) Input.touchMode = false;
});
canvas.addEventListener('mousedown', (e) => {
  Sound.init();
  if (e.button === 2 && G && G.state === 'play') Input.dashPressed = true;
});
window.addEventListener('contextmenu', (e) => { if (G && G.state === 'play') e.preventDefault(); });

// ---- 触屏：左半屏虚拟摇杆，右半屏点按冲刺，自动瞄准 ----
const stickEl = document.getElementById('stick');
const knobEl = document.getElementById('knob');
function onTouchStart(e) {
  if (!G || G.state !== 'play') return;
  Input.touchMode = true;
  Sound.init();
  for (const t of e.changedTouches) {
    if (t.clientX < window.innerWidth / 2 && Input.stick.id === null) {
      Input.stick.id = t.identifier; Input.stick.active = true;
      Input.stick.ox = t.clientX; Input.stick.oy = t.clientY;
      Input.stick.dx = Input.stick.dy = 0;
      stickEl.style.display = 'block';
      stickEl.style.left = t.clientX + 'px'; stickEl.style.top = t.clientY + 'px';
      knobEl.style.transform = 'translate(-50%,-50%)';
    } else if (t.clientX >= window.innerWidth / 2) {
      Input.dashPressed = true;
    }
  }
  e.preventDefault();
}
function onTouchMove(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === Input.stick.id) {
      let dx = t.clientX - Input.stick.ox, dy = t.clientY - Input.stick.oy;
      const R = 55, l = Math.hypot(dx, dy);
      if (l > R) { dx = dx / l * R; dy = dy / l * R; }
      Input.stick.dx = dx / R; Input.stick.dy = dy / R;
      knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }
  }
  if (G && G.state === 'play' && Input.stick.active) e.preventDefault();
}
function onTouchEnd(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === Input.stick.id) {
      Input.stick.id = null; Input.stick.active = false; Input.stick.dx = Input.stick.dy = 0;
      stickEl.style.display = 'none';
    }
  }
}
canvas.addEventListener('touchstart', onTouchStart, { passive: false });
window.addEventListener('touchmove', onTouchMove, { passive: false });
window.addEventListener('touchend', onTouchEnd);
window.addEventListener('touchcancel', onTouchEnd);

// ---- 主循环（固定 60Hz 逻辑步长，保证回声录制与回放逐帧一致）----
let acc = 0, lastT = performance.now();
function frame(now) {
  let dt = (now - lastT) / 1000; lastT = now;
  if (dt > 0.1) dt = 0.1;
  if (G && G.state === 'play') {
    acc += dt;
    let n = 0;
    while (acc >= DT && n++ < 6) {
      step();
      acc -= DT;
      if (G.state !== 'play') { acc = 0; break; }
    }
  } else {
    acc = 0;
    if (G && (G.state === 'over' || G.state === 'win')) { G.time += dt; updateFx(); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (G) renderGame(); else renderAttract(dt);
  updateGameControls();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', resize);
Save.load();
applySettings();
resize();
bindUI();
UI.menu();
requestAnimationFrame(frame);

function updateGameControls() {
  const active = G?.state === 'play';
  document.getElementById('game-controls').hidden = !active;
  const b = document.getElementById('btn-sync');
  const ready = active && G.sync >= 100;
  b.disabled = !ready;
  const label = ready ? '同步爆发 Q' : `同步 ${Math.floor(G?.sync || 0)}%`;
  if (b.textContent !== label) b.textContent = label;
}

// 调试/自动化测试钩子
window.__echo = { get G() { return G; }, step, newRun, chooseUpgrade, Save };

