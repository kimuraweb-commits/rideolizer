const { app, BrowserWindow, globalShortcut, ipcMain, dialog, safeStorage } = require('electron');
const path = require('path');
const { spawnSync } = require('child_process');
const fs = require('fs');
const {
  bootDesktopRuntime,
  writeStoredSshPassword,
  resolveSshPassword,
} = require('./desktopBoot');
const { loadProjectEnv } = require('./loadEnv');

let mainWindow = null;
let promptWindow = null;
let runtime = null;
let booting = false;

function projectRoot() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'app')
    : path.join(__dirname, '..');
}

function log(msg) {
  const line = `[desktop] ${msg}`;
  console.log(line);
}

function ensureFrontendBuild(root) {
  const distIndex = path.join(root, 'dist', 'index.html');
  if (!frontendNeedsBuild(root)) return;
  log('Frontend build frissítése…');
  const result = spawnSync('npm', ['run', 'build'], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
    shell: true,
  });
  if (result.status !== 0 || !fs.existsSync(distIndex)) {
    throw new Error('A frontend build nem sikerült. Futtasd: npm run build');
  }
}

function createMainWindow(url) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    title: 'Velonizer',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      enableBlinkFeatures: 'WebBluetooth',
    },
  });

  mainWindow.loadURL(url);

  if (process.env.VELONIZER_DEVTOOLS === '1') {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.webContents.on('did-fail-load', () => {
    setTimeout(() => {
      if (mainWindow) mainWindow.reload();
    }, 1000);
  });

  mainWindow.webContents.session.setBluetoothPairingHandler((_details, callback) => {
    callback();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function askSshPassword() {
  return new Promise((resolve, reject) => {
    if (promptWindow) {
      promptWindow.focus();
      return;
    }
    promptWindow = new BrowserWindow({
      width: 460,
      height: 360,
      resizable: false,
      minimizable: false,
      maximizable: false,
      title: 'Velonizer – adatbázis',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
      },
    });
    promptWindow.setMenuBarVisibility(false);
    promptWindow.loadFile(path.join(__dirname, 'sshPrompt.html'));

    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      ipcMain.removeAllListeners('desktop-ssh-password');
      ipcMain.removeAllListeners('desktop-ssh-cancel');
      const win = promptWindow;
      promptWindow = null;
      if (win && !win.isDestroyed()) win.close();
      fn(value);
    };

    ipcMain.once('desktop-ssh-password', (_e, password) => {
      finish(resolve, String(password || ''));
    });
    ipcMain.once('desktop-ssh-cancel', () => {
      finish(reject, new Error('A kapcsolat megszakítva.'));
    });
    promptWindow.on('closed', () => {
      promptWindow = null;
      if (!settled) finish(reject, new Error('A kapcsolat megszakítva.'));
    });
  });
}

function maxMtime(dir, exts) {
  let max = 0;
  if (!fs.existsSync(dir)) return 0;
  const walk = (p) => {
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (p.includes('node_modules') || p.endsWith('/dist') || p.endsWith('/archive')) return;
      for (const name of fs.readdirSync(p)) walk(path.join(p, name));
      return;
    }
    if (exts.some((e) => p.endsWith(e)) && st.mtimeMs > max) max = st.mtimeMs;
  };
  walk(dir);
  return max;
}

function frontendNeedsBuild(root) {
  const distIndex = path.join(root, 'dist', 'index.html');
  if (!fs.existsSync(distIndex)) return true;
  const distTime = fs.statSync(distIndex).mtimeMs;
  const files = ['App.tsx', 'index.tsx', 'index.html', 'vite.config.ts'];
  for (const f of files) {
    const p = path.join(root, f);
    if (fs.existsSync(p) && fs.statSync(p).mtimeMs > distTime) return true;
  }
  const dirs = ['components', 'utils', 'services', 'contexts'];
  if (dirs.some((d) => maxMtime(path.join(root, d), ['.ts', '.tsx', '.css']) > distTime)) return true;
  return maxMtime(path.join(root, 'palya-svg'), ['.svg']) > distTime;
}

async function startRuntime() {
  const root = projectRoot();
  loadProjectEnv(root);
  ensureFrontendBuild(root);

  const userDataPath = app.getPath('userData');
  let password = resolveSshPassword({
    env: process.env,
    userDataPath,
    safeStorage,
  });

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (password) process.env.SSH_PASSWORD = password;
      runtime = await bootDesktopRuntime({
        projectRoot: root,
        userDataPath,
        safeStorage,
        log,
      });
      return runtime;
    } catch (err) {
      const needsPassword = err && (err.code === 'SSH_PASSWORD_REQUIRED' || /SSH|jelszó|tunnel/i.test(String(err.message)));
      if (!needsPassword || attempt === 2) throw err;
      password = await askSshPassword();
      if (!password) throw new Error('A kapcsolat megszakítva.');
      process.env.SSH_PASSWORD = password;
      writeStoredSshPassword(userDataPath, safeStorage, password);
    }
  }
  throw new Error('Nem sikerült elindítani az asztali környezetet.');
}

async function boot() {
  if (booting) return;
  booting = true;
  try {
    const started = await startRuntime();
    createMainWindow(started.url);
  } catch (err) {
    dialog.showErrorBox('Velonizer indítási hiba', err instanceof Error ? err.message : String(err));
    app.quit();
  } finally {
    booting = false;
  }
}

function shutdownRuntime() {
  if (runtime?.api) {
    try { runtime.api.kill('SIGTERM'); } catch { /* */ }
  }
  if (runtime?.tunnel?.started && runtime.tunnel.child) {
    try { runtime.tunnel.child.kill('SIGTERM'); } catch { /* */ }
  }
  runtime = null;
}

app.whenReady().then(() => {
  boot();

  app.on('select-bluetooth-device', (event, deviceList, callback) => {
    event.preventDefault();
    if (deviceList && deviceList.length > 0) {
      callback(deviceList[0].deviceId);
    } else {
      callback('');
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      if (runtime?.url) createMainWindow(runtime.url);
      else boot();
    }
  });
});

app.on('window-all-closed', () => {
  globalShortcut.unregisterAll();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  shutdownRuntime();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
