'use strict';

const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

const isDev = !app.isPackaged && process.argv.includes('--dev');
const startHidden = process.argv.includes('--hidden');
const DEV_URL = 'http://127.0.0.1:5173';

let win = null;
let tray = null;
let closeToTray = false;
let quitting = false;

app.setAppUserModelId('com.nextup.app');

function iconPath() {
  return path.join(__dirname, '..', 'build', 'icon.png');
}

function appIcon() {
  const p = iconPath();
  return fs.existsSync(p) ? nativeImage.createFromPath(p) : undefined;
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function showWindow() {
  if (!win) {
    createWindow();
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 860,
    minHeight: 600,
    show: false,
    backgroundColor: '#0e1016',
    title: 'Nextup',
    icon: appIcon(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Keep reminders ticking while the window is hidden in the tray.
      backgroundThrottling: false,
    },
  });

  win.once('ready-to-show', () => {
    // When launched at login (--hidden) stay in the tray, but never hide the
    // window if there is no tray icon to bring it back from.
    if (startHidden && tray) return;
    win.show();
  });

  if (isDev) {
    win.loadURL(DEV_URL);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev ? url.startsWith(DEV_URL) : url.startsWith('file://');
    if (!allowed) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });

  win.on('close', (event) => {
    if (!quitting && closeToTray && tray) {
      event.preventDefault();
      win.hide();
    }
  });

  win.on('closed', () => {
    win = null;
  });
}

function createTray() {
  const p = iconPath();
  if (!fs.existsSync(p)) return;
  const image = nativeImage.createFromPath(p).resize({ width: 16, height: 16 });
  tray = new Tray(image);
  tray.setToolTip('Nextup');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Nextup', click: showWindow },
      {
        label: 'Roll the dice',
        click: () => {
          showWindow();
          send('nextup:action', 'dice');
        },
      },
      { type: 'separator' },
      {
        label: 'Quit',
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]),
  );
  tray.on('click', showWindow);
}

function registerIpc() {
  ipcMain.on('nextup:set-close-to-tray', (_event, value) => {
    closeToTray = !!value;
  });

  ipcMain.handle('nextup:get-auto-launch', () => app.getLoginItemSettings().openAtLogin);

  ipcMain.handle('nextup:set-auto-launch', (_event, value) => {
    // Registering the development Electron binary as a login item would be wrong.
    if (!app.isPackaged) return false;
    app.setLoginItemSettings({ openAtLogin: !!value, args: value ? ['--hidden'] : [] });
    return app.getLoginItemSettings().openAtLogin;
  });

  ipcMain.on('nextup:notify', (_event, payload) => {
    if (!Notification.isSupported() || !payload) return;
    const n = new Notification({
      title: String(payload.title || 'Nextup').slice(0, 120),
      body: String(payload.body || '').slice(0, 300),
      icon: appIcon(),
    });
    n.on('click', () => {
      showWindow();
      if (payload.itemId) send('nextup:navigate', { itemId: String(payload.itemId) });
    });
    n.show();
  });

  ipcMain.on('nextup:open-external', (_event, url) => {
    if (typeof url === 'string' && /^https:\/\//i.test(url)) shell.openExternal(url);
  });

  ipcMain.handle('nextup:app-version', () => app.getVersion());
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());

  app.whenReady().then(() => {
    // Hidden menu: keeps copy/paste, zoom, reload and dev tools shortcuts working.
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'editMenu' }, { role: 'viewMenu' }]));
    registerIpc();
    createTray();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('before-quit', () => {
    quitting = true;
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
