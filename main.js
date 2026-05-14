const { app, Tray, Menu, BrowserWindow, nativeImage, ipcMain, Notification, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const zlib = require('zlib');

const CREDENTIALS_PATH = path.join(process.env.HOME, '.claude', '.credentials.json');
const SPRITES_PATH = path.join(__dirname, 'sprites.json');

app.disableHardwareAcceleration();

let spriteData = [];
try { spriteData = JSON.parse(fs.readFileSync(SPRITES_PATH, 'utf-8')); } catch {}

let tray = null;
let popupWindow = null;
let usageData = { s: 0, sr: 0, w: 0, wr: 0, st: 'unknown', ok: false };
let userData = { email: '', plan: '' };
let lastPollTime = 0;
const WIN_W = 280;
const WIN_H = 290;

function readCredentials() {
  try {
    const raw = fs.readFileSync(CREDENTIALS_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function readToken() {
  const creds = readCredentials();
  return creds?.claudeAiOauth?.accessToken || creds?.accessToken || null;
}

function apiFetch(path, method, body) {
  return new Promise((resolve, reject) => {
    const token = readToken();
    if (!token) { reject(new Error('no-token')); return; }

    const opts = {
      hostname: 'api.anthropic.com',
      path,
      method: method || 'GET',
      headers: {
        'x-api-key': token,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'oauth-2025-04-20,claude-code-20250219',
        'User-Agent': 'claude-code/2.1.5'
      }
    };

    if (body) {
      const b = JSON.stringify(body);
      opts.headers['Content-Type'] = 'application/json';
      opts.headers['Content-Length'] = Buffer.byteLength(b);
    }

    const req = https.request(opts, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => resolve({ headers: res.headers, body: data, status: res.statusCode }));
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function fetchUsage() {
  try {
    const { headers } = await apiFetch('/v1/messages', 'POST', {
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1,
      messages: [{ role: 'user', content: 'hi' }]
    });

    const now = Math.floor(Date.now() / 1000);
    const s5hUtil = parseFloat(headers['anthropic-ratelimit-unified-5h-utilization'] || 0);
    const s5hReset = parseInt(headers['anthropic-ratelimit-unified-5h-reset'] || 0);
    const s7dUtil = parseFloat(headers['anthropic-ratelimit-unified-7d-utilization'] || 0);
    const s7dReset = parseInt(headers['anthropic-ratelimit-unified-7d-reset'] || 0);
    const status = headers['anthropic-ratelimit-unified-5h-status'] || 'unknown';

    const s = Math.round(s5hUtil * 100);
    const sr = Math.max(0, Math.round((s5hReset - now) / 60));
    const w = Math.round(s7dUtil * 100);
    const wr = Math.max(0, Math.round((s7dReset - now) / 60));

    const prev = usageData;
    usageData = { s, sr, w, wr, st: status, ok: true };
    lastPollTime = Date.now();

    updateTray();
    sendToRenderer('usage-update', usageData);

    if (prev.ok && (s !== prev.s || w !== prev.w)) {
      showNotification(s, w);
    }
  } catch (e) {
    usageData = { ...usageData, ok: false, st: e.message === 'no-token' ? 'no-token' : 'error' };
    updateTray();
  }
}

async function fetchUserInfo() {
  try {
    const { body, status } = await apiFetch('/api/oauth/claude_cli/client_data');
    if (status === 200 && body) {
      const parsed = JSON.parse(body);
      const creds = readCredentials();
      userData = {
        email: parsed.email || parsed.client_email || '',
        plan: creds?.claudeAiOauth?.subscriptionType || parsed.plan || ''
      };
    }
  } catch {
    const creds = readCredentials();
    userData = { email: '', plan: creds?.claudeAiOauth?.subscriptionType || '' };
  }
  sendToRenderer('user-update', userData);
}

function showNotification(s, w) {
  if (!Notification.isSupported()) return;
  const color = s > 80 ? '🔴' : s > 50 ? '🟡' : '🟢';
  new Notification({
    title: 'Claude Usage Update',
    body: `${color} Session: ${s}% | Weekly: ${w}%`,
    silent: true
  }).show();
}

function getUsageColor(pct) {
  if (pct >= 85) return { r: 239, g: 68, b: 68 };
  if (pct >= 60) return { r: 245, g: 158, b: 11 };
  if (pct >= 30) return { r: 234, g: 179, b: 8 };
  return { r: 34, g: 197, b: 94 };
}

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  const table = new Int32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++)
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c;
  }
  for (let i = 0; i < buf.length; i++)
    crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeB = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeB, data]);
  const crcV = Buffer.alloc(4);
  crcV.writeUInt32BE(crc32(crcData));
  return Buffer.concat([len, typeB, data, crcV]);
}

function encodePNG(width, height, rgba) {
  const rowSize = 1 + width * 4;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    raw[y * rowSize] = 0;
    rgba.copy(raw, y * rowSize + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))]);
}

function createTrayIcon(sessionPct, status) {
  const size = 22;
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2, cy = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx, dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const idx = (y * size + x) * 4;

      if (dist > 10) continue;

      const color = (status === 'limited' || status === 'blocked')
        ? { r: 168, g: 85, b: 247 }
        : getUsageColor(sessionPct);

      if (dist <= 5) {
        rgba[idx] = color.r; rgba[idx + 1] = color.g;
        rgba[idx + 2] = color.b; rgba[idx + 3] = 255;
      } else {
        const angle = Math.atan2(dy, dx) + Math.PI / 2;
        const pct = ((angle / (2 * Math.PI)) % 1 + 1) % 1;
        if (pct <= Math.min(sessionPct / 100, 1)) {
          rgba[idx] = color.r; rgba[idx + 1] = color.g;
          rgba[idx + 2] = color.b; rgba[idx + 3] = 255;
        } else {
          rgba[idx] = 60; rgba[idx + 1] = 60;
          rgba[idx + 2] = 60; rgba[idx + 3] = 255;
        }
      }
    }
  }

  const png = encodePNG(size, size, rgba);
  return nativeImage.createFromBuffer(png);
}

function updateTray() {
  if (!tray) return;
  const { s, w, st } = usageData;
  const icon = createTrayIcon(s, st);
  tray.setImage(icon);

  const statusText = st === 'limited' ? '⚠ Limited' : st === 'blocked' ? '🚫 Blocked' : '✅ Allowed';
  const tooltip = `Session: ${s}% | Weekly: ${w}% | ${statusText}`;
  tray.setToolTip(tooltip);
}

function sendToRenderer(channel, data) {
  if (popupWindow && !popupWindow.isDestroyed() && popupWindow.webContents) {
    popupWindow.webContents.send(channel, data);
  }
}

function createPopupWindow() {
  popupWindow = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    show: false,
    frame: false,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    transparent: true,
    hasShadow: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  popupWindow.loadFile('index.html');
  popupWindow.setVisibleOnAllWorkspaces(true);

  popupWindow.on('blur', () => {
    if (popupWindow && !popupWindow.isDestroyed()) popupWindow.hide();
  });
}

function togglePopup() {
  if (!popupWindow || popupWindow.isDestroyed()) {
    createPopupWindow();
  }

  if (popupWindow.isVisible()) {
    popupWindow.hide();
  } else {
    popupWindow.show();
    const tb = tray.getBounds();
    let x = Math.round(tb.x + tb.width / 2 - WIN_W / 2);
    let y = tb.y - WIN_H - 4;
    if (y < 0) y = tb.y + tb.height + 4;
    popupWindow.setPosition(x, y);
    sendToRenderer('usage-update', usageData);
    sendToRenderer('user-update', userData);
    fetchUsage();
  }
}

function createTray() {
  const icon = createTrayIcon(0, 'unknown');
  tray = new Tray(icon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show Usage',
      click: togglePopup
    },
    { type: 'separator' },
    {
      label: 'Refresh Now',
      click: () => fetchUsage()
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => app.quit()
    }
  ]);

  tray.setContextMenu(contextMenu);
  tray.setToolTip('Claude Usage: --');
  tray.on('click', togglePopup);
}

ipcMain.handle('refresh', () => {
  fetchUsage();
  fetchUserInfo();
});

ipcMain.handle('get-sprites', () => spriteData);

app.whenReady().then(() => {
  createTray();
  createPopupWindow();

  popupWindow.once('ready-to-show', () => {
    popupWindow.setPosition(-10000, -10000);
    popupWindow.showInactive();
    popupWindow.hide();
  });

  fetchUsage();
  fetchUserInfo();
});

app.on('window-all-closed', (e) => e.preventDefault());

app.on('before-quit', () => {});
