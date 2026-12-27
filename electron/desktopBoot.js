const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { loadProjectEnv } = require('./loadEnv');

const TUNNEL_PORT = 3307;
const DEFAULT_API_PORT = 3011;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function portOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host }, () => {
      socket.end();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
    socket.setTimeout(800, () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function waitForPort(port, timeoutMs = 20000) {
  const start = Date.now();
  return (async () => {
    while (Date.now() - start < timeoutMs) {
      if (await portOpen(port)) return true;
      await sleep(250);
    }
    return false;
  })();
}

function fetchJson(url, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, json: JSON.parse(body) });
        } catch {
          resolve({ status: res.statusCode, json: null, raw: body });
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      reject(new Error('timeout'));
    });
  });
}

async function waitForHealth(port, timeoutMs = 45000) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetchJson(`http://127.0.0.1:${port}/api/health`);
      last = res;
      if (res.status === 200 && res.json?.database === 'connected') return res.json;
    } catch (e) {
      last = e;
    }
    await sleep(400);
  }
  const detail = last?.json?.error || last?.message || last?.raw || 'ismeretlen hiba';
  throw new Error(`Az adatbázis nem lett elérhető: ${detail}`);
}

function credentialPath(userDataPath) {
  return path.join(userDataPath, 'rackhost-ssh.bin');
}

function readStoredSshPassword(userDataPath, safeStorage) {
  const file = credentialPath(userDataPath);
  if (!fs.existsSync(file)) return null;
  try {
    const buf = fs.readFileSync(file);
    if (safeStorage?.isEncryptionAvailable?.()) {
      return safeStorage.decryptString(buf);
    }
    return buf.toString('utf8');
  } catch {
    return null;
  }
}

function writeStoredSshPassword(userDataPath, safeStorage, password) {
  const file = credentialPath(userDataPath);
  fs.mkdirSync(userDataPath, { recursive: true });
  if (safeStorage?.isEncryptionAvailable?.()) {
    fs.writeFileSync(file, safeStorage.encryptString(password));
  } else {
    fs.writeFileSync(file, password, { mode: 0o600 });
  }
}

function resolveSshPassword({ env, userDataPath, safeStorage }) {
  return (
    env.SSH_PASSWORD ||
    process.env.SSH_PASSWORD ||
    readStoredSshPassword(userDataPath, safeStorage) ||
    null
  );
}

function writeAskPass(password) {
  const file = path.join(os.tmpdir(), `velonizer-askpass-${process.pid}-${Date.now()}.sh`);
  const escaped = String(password).replace(/'/g, `'\\''`);
  fs.writeFileSync(file, `#!/bin/sh\nprintf '%s\\n' '${escaped}'\n`, { mode: 0o700 });
  return file;
}

async function startMysqlTunnel({ env, password, log }) {
  if (await portOpen(TUNNEL_PORT)) {
    log(`MySQL tunnel már fut: 127.0.0.1:${TUNNEL_PORT}`);
    return { started: false, child: null };
  }
  if (!password) {
    const err = new Error('SSH_PASSWORD_REQUIRED');
    err.code = 'SSH_PASSWORD_REQUIRED';
    throw err;
  }

  const user = env.RACKHOST_SSH_USER || process.env.RACKHOST_SSH_USER || 'c6675velonizer';
  const host = env.RACKHOST_SSH_HOST || process.env.RACKHOST_SSH_HOST || 'wh06.rackhost.hu';
  const askpass = writeAskPass(password);
  log(`SSH tunnel indítása: ${user}@${host} → 127.0.0.1:${TUNNEL_PORT}`);

  const child = spawn(
    'ssh',
    [
      '-o', 'StrictHostKeyChecking=accept-new',
      '-o', 'ServerAliveInterval=30',
      '-o', 'ServerAliveCountMax=6',
      '-o', 'ExitOnForwardFailure=yes',
      '-o', 'PreferredAuthentications=password,keyboard-interactive,publickey',
      '-N',
      '-L', `${TUNNEL_PORT}:127.0.0.1:3306`,
      `${user}@${host}`,
    ],
    {
      env: {
        ...process.env,
        DISPLAY: process.env.DISPLAY || ':0',
        SSH_ASKPASS: askpass,
        SSH_ASKPASS_REQUIRE: 'force',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d.toString(); });
  child.on('exit', (code) => {
    try { fs.unlinkSync(askpass); } catch { /* */ }
    if (code && code !== 0) log(`SSH tunnel kilépett: ${code} ${stderr.trim()}`);
  });

  const ok = await waitForPort(TUNNEL_PORT, 20000);
  try { fs.unlinkSync(askpass); } catch { /* */ }
  if (!ok) {
    try { child.kill('SIGTERM'); } catch { /* */ }
    throw new Error(`A MySQL SSH tunnel nem indult el. ${stderr.trim() || 'Ellenőrizd a Rackhost SSH jelszót.'}`);
  }
  log('MySQL tunnel kész.');
  return { started: true, child };
}

async function pickApiPort() {
  const preferred = Number(process.env.VELONIZER_DESKTOP_PORT) || DEFAULT_API_PORT;
  if (!(await portOpen(preferred))) return preferred;
  for (let p = preferred + 1; p < preferred + 20; p++) {
    if (!(await portOpen(p))) return p;
  }
  throw new Error('Nincs szabad port az asztali API-nak.');
}

function startApiServer({ projectRoot, port, log }) {
  const apiPath = path.join(projectRoot, 'server', 'api-server.js');
  const child = spawn(process.execPath, [apiPath], {
    cwd: projectRoot,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PORT: String(port),
      VELONIZER_DESKTOP: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (d) => log(d.toString().trimEnd()));
  child.stderr.on('data', (d) => log(d.toString().trimEnd()));
  child.on('exit', (code) => log(`API kilépett: ${code}`));
  return child;
}

async function bootDesktopRuntime({ projectRoot, userDataPath, safeStorage, log = console.log }) {
  const env = loadProjectEnv(projectRoot);
  const distIndex = path.join(projectRoot, 'dist', 'index.html');
  if (!fs.existsSync(distIndex)) {
    throw new Error('Hiányzik a dist/index.html. Futtasd: npm run build');
  }

  const password = resolveSshPassword({ env, userDataPath, safeStorage });
  const tunnel = await startMysqlTunnel({ env, password, log });
  const port = await pickApiPort();
  log(`Asztali API indítása: ${port}`);
  const api = startApiServer({ projectRoot, port, log });
  try {
    await waitForHealth(port);
  } catch (err) {
    try { api.kill('SIGTERM'); } catch { /* */ }
    throw err;
  }
  log(`Adatbázis kapcsolat kész. App: http://127.0.0.1:${port}`);
  return { port, api, tunnel, url: `http://127.0.0.1:${port}` };
}

module.exports = {
  bootDesktopRuntime,
  resolveSshPassword,
  writeStoredSshPassword,
  startMysqlTunnel,
  TUNNEL_PORT,
};
