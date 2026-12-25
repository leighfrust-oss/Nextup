'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const handler = (_event, payload) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('nextup', {
  isElectron: true,
  notify: (title, body, itemId) => ipcRenderer.send('nextup:notify', { title, body, itemId }),
  setCloseToTray: (value) => ipcRenderer.send('nextup:set-close-to-tray', !!value),
  getAutoLaunch: () => ipcRenderer.invoke('nextup:get-auto-launch'),
  setAutoLaunch: (value) => ipcRenderer.invoke('nextup:set-auto-launch', !!value),
  openExternal: (url) => ipcRenderer.send('nextup:open-external', url),
  version: () => ipcRenderer.invoke('nextup:app-version'),
  onNavigate: (cb) => subscribe('nextup:navigate', cb),
  onAction: (cb) => subscribe('nextup:action', cb),
});
