#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const BASE = 'https://claudepix.vercel.app';
const OUT = path.join(__dirname, 'sprites.json');

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

const FAKE_DOC = {
  getElementById: () => ({ style: {}, appendChild: () => {}, addEventListener: () => {}, innerHTML: '' }),
  createElement: () => ({ style: {}, appendChild: () => {}, addEventListener: () => {} }),
};

async function main() {
  console.log('Fetching manifest...');
  const appJs = await get(`${BASE}/app.js`);
  const m = appJs.match(/const\s+MANIFEST\s*=\s*(\[[^\]]+\])/);
  if (!m) throw new Error('MANIFEST not found');
  const manifest = eval(m[1]);
  console.log(`Found ${manifest.length} animations`);

  const engine = await get(`${BASE}/animations/creature-engine.js`);
  const items = [];

  for (const file of manifest) {
    process.stdout.write(`  ${file} ... `);
    try {
      const html = await get(`${BASE}/animations/${file}`);
      const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]);
      if (!scripts.length) { console.log('skip'); continue; }

      const ctx = vm.createContext({
        window: {}, document: FAKE_DOC, console, setTimeout,
        requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
        performance: { now: () => 0 },
      });

      vm.runInContext(engine, ctx);
      if (ctx.window.PixelEngine) ctx.window.PixelEngine.mount = () => ({});
      vm.runInContext(scripts[scripts.length - 1], ctx);

      let frames, palette, name;
      if (ctx.window.PRESET) {
        const p = ctx.window.PRESET;
        name = p.name;
        frames = p.frames.map(f => ({ hold: f.hold, grid: f.frame }));
        palette = ['transparent', '#CD7F6A', '#0f0f0f'];
      } else if (ctx.window.FRAMES) {
        name = file.replace(/\.html$/i, '').replace(/_/g, ' ');
        frames = ctx.window.FRAMES.map(f => ({ hold: f.hold, grid: f.frame }));
        palette = ctx.window.PAL || ['transparent', '#CD7F6A', '#0f0f0f'];
      } else {
        console.log('no frames'); continue;
      }

      items.push({ name, file, frames, palette });
      console.log(`${frames.length} frames`);
    } catch (e) {
      console.log(`err: ${e.message}`);
    }
  }

  fs.writeFileSync(OUT, JSON.stringify(items, null, 2));
  console.log(`\nSaved ${items.length} sprites to ${OUT}`);
}

main().catch(console.error);
