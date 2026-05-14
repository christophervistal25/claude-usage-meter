const sessionCanvas = document.getElementById('sessionGauge');
const weeklyCanvas = document.getElementById('weeklyGauge');
const sessionPctEl = document.getElementById('sessionPct');
const weeklyPctEl = document.getElementById('weeklyPct');
const sessionResetEl = document.getElementById('sessionReset');
const weeklyResetEl = document.getElementById('weeklyReset');
const statusEl = document.getElementById('statusBadge');
const accountEl = document.getElementById('accountInfo');
const refreshBtn = document.getElementById('refreshBtn');
const spriteCanvas = document.getElementById('spriteCanvas');
const spriteCtx = spriteCanvas.getContext('2d');

let spriteData = null;
let currentAnim = null;
let animFrame = 0;
let animTimer = null;

const SPRITE_PALETTE = ['transparent', '#CD7F6A', '#0f0f0f'];

function renderSprite(grid, palette) {
  const w = spriteCanvas.width;
  const h = spriteCanvas.height;
  const cell = w / 20;
  spriteCtx.clearRect(0, 0, w, h);
  for (let r = 0; r < 20; r++) {
    for (let c = 0; c < 20; c++) {
      const v = grid[r * 20 + c];
      if (v > 0) {
        spriteCtx.fillStyle = (palette || SPRITE_PALETTE)[v] || SPRITE_PALETTE[v];
        spriteCtx.fillRect(c * cell, r * cell, cell, cell);
      }
    }
  }
}

function pickAnimation(s) {
  if (!spriteData || !spriteData.length) return null;
  if (s >= 85) return spriteData.find(a => a.n === 'dance djmix') || spriteData[0];
  if (s >= 60) return spriteData.find(a => a.n === 'dance bounce') || spriteData[0];
  if (s >= 30) return spriteData.find(a => a.n === 'work coding') || spriteData[0];
  return spriteData.find(a => a.n === 'idle breathe') || spriteData[0];
}

function startAnimation(anim) {
  if (animTimer) { clearInterval(animTimer); animTimer = null; }
  if (!anim || !anim.f || !anim.f.length) return;
  currentAnim = anim;
  animFrame = 0;
  playFrame();
}

function playFrame() {
  if (!currentAnim || !currentAnim.f || !currentAnim.f.length) return;
  const frame = currentAnim.f[animFrame];
  renderSprite(frame.g, SPRITE_PALETTE);
  animTimer = setTimeout(() => {
    animFrame = (animFrame + 1) % currentAnim.f.length;
    playFrame();
  }, frame.h);
}

function switchAnimation(pct) {
  const newAnim = pickAnimation(pct);
  if (newAnim !== currentAnim) startAnimation(newAnim);
}

function getColor(pct) {
  if (pct >= 85) return { r: 239, g: 68, b: 68 };
  if (pct >= 60) return { r: 245, g: 158, b: 11 };
  if (pct >= 30) return { r: 234, g: 179, b: 8 };
  return { r: 34, g: 197, b: 94 };
}

function formatColor(c) {
  return `rgb(${c.r},${c.g},${c.b})`;
}

function drawGauge(canvas, pct) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const outerR = 44;
  const innerR = 32;
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + (pct / 100) * Math.PI * 2;

  ctx.clearRect(0, 0, w, h);

  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.arc(cx, cy, innerR, Math.PI * 2, 0, true);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();

  if (pct > 0) {
    const color = getColor(pct);
    const c = `rgba(${color.r},${color.g},${color.b},0.9)`;

    const glow = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    glow.addColorStop(0, `rgba(${color.r},${color.g},${color.b},0.15)`);
    glow.addColorStop(1, `rgba(${color.r},${color.g},${color.b},0)`);
    ctx.beginPath();
    ctx.arc(cx, cy, outerR + 4, 0, Math.PI * 2);
    ctx.arc(cx, cy, innerR - 4, Math.PI * 2, 0, true);
    ctx.closePath();
    ctx.fillStyle = glow;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, outerR, startAngle, endAngle);
    ctx.arc(cx, cy, innerR, endAngle, startAngle, true);
    ctx.closePath();
    ctx.fillStyle = c;
    ctx.fill();
  }
}

function formatTime(minutes) {
  if (!minutes || minutes <= 0) return 'any moment';
  if (minutes < 60) return `${minutes}m`;
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = Math.round(minutes % 60);
  const parts = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0 && d === 0) parts.push(`${m}m`);
  return parts.join(' ');
}

function getStatusText(st) {
  switch (st) {
    case 'limited': return '⚠ Rate Limited';
    case 'blocked': return '🚫 Blocked';
    case 'error': return '⚠ API Error';
    case 'no-token': return '⚠ No Token';
    case 'allowed': return '✅ Allowed';
    default: return '⏳ Waiting...';
  }
}

function getStatusColor(st, pct) {
  if (st === 'limited' || st === 'blocked') return '#a855f7';
  if (st === 'error' || st === 'no-token') return '#ef4444';
  if (pct >= 85) return '#ef4444';
  if (pct >= 60) return '#f59e0b';
  return '#22c55e';
}

function updateDisplay(data) {
  const s = Math.min(data.s || 0, 100);
  const w = Math.min(data.w || 0, 100);

  drawGauge(sessionCanvas, s);
  drawGauge(weeklyCanvas, w);

  sessionPctEl.textContent = `${s}%`;
  sessionPctEl.style.color = formatColor(getColor(s));
  weeklyPctEl.textContent = `${w}%`;
  weeklyPctEl.style.color = formatColor(getColor(w));

  sessionResetEl.textContent = `Session resets in ${formatTime(data.sr)}`;
  weeklyResetEl.textContent = `Weekly resets in ${formatTime(data.wr)}`;

  const statusColor = getStatusColor(data.st, s);
  statusEl.textContent = getStatusText(data.st);
  statusEl.style.color = statusColor;
  statusEl.style.background = statusColor.replace(')', ',0.08)').replace('rgb', 'rgba');

  switchAnimation(s);
}

function updateAccount(data) {
  const parts = [];
  if (data.email) parts.push(data.email);
  if (data.plan) parts.push(`<span class="plan-badge">${data.plan}</span>`);
  accountEl.innerHTML = parts.join(' · ') || '—';
}

refreshBtn.addEventListener('click', () => {
  refreshBtn.classList.add('spinning');
  window.claudeUsage.refresh().then(() => {
    setTimeout(() => refreshBtn.classList.remove('spinning'), 300);
  });
});

window.claudeUsage.onUpdate((data) => updateDisplay(data));
window.claudeUsage.onUserUpdate((data) => updateAccount(data));

window.claudeUsage.getSprites().then((data) => {
  spriteData = data;
  startAnimation(spriteData?.[0] || null);
});
