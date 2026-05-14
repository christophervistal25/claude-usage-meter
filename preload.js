const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('claudeUsage', {
  refresh: () => ipcRenderer.invoke('refresh'),
  getSprites: () => ipcRenderer.invoke('get-sprites'),
  onUpdate: (callback) => {
    ipcRenderer.on('usage-update', (_event, data) => callback(data));
  },
  onUserUpdate: (callback) => {
    ipcRenderer.on('user-update', (_event, data) => callback(data));
  }
});
