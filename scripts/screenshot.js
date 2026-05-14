const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 280,
    height: 290,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });

  await win.loadFile(path.join(__dirname, 'screenshot.html'));
  await new Promise(r => setTimeout(r, 1000));

  win.show();
  await new Promise(r => setTimeout(r, 500));

  const image = await win.capturePage();
  const outPath = path.join(__dirname, '..', 'assets', 'screenshot.png');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, image.toPNG());

  console.log('Screenshot saved to', outPath);
  app.quit();
});
