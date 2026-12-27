#!/usr/bin/env node
/**
 * Render start: Rackhost MySQL is not reachable on the public 3306 port,
 * so the API opens an SSH local forward, then starts the Express server.
 */
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '.env.local'), override: !process.env.RENDER });

const TUNNEL_PORT = Number(process.env.MYSQL_TUNNEL_PORT || 3307);
const SSH_HOST = (process.env.RACKHOST_SSH_HOST || 'wh06.rackhost.hu').trim();
const SSH_USER = (process.env.RACKHOST_SSH_USER || 'c6675rideolizer').trim();
const SSH_PASSWORD = process.env.SSH_PASSWORD || '';

function mysqlUrlToHttp(dbUrl) {
  return String(dbUrl || '').replace(/^mysqls?:/i, 'http:');
}

function httpUrlToMysql(httpUrl, original) {
  const scheme = /^mysqls:/i.test(original) ? 'mysqls:' : 'mysql:';
  return String(httpUrl).replace(/^http:/i, scheme);
}

function rewriteDatabaseUrlToTunnel(dbUrl, port = TUNNEL_PORT) {
  if (!dbUrl) return dbUrl;
  const parsed = new URL(mysqlUrlToHttp(dbUrl));
  parsed.hostname = '127.0.0.1';
  parsed.port = String(port);
  return httpUrlToMysql(parsed.toString(), dbUrl);
}

function shouldOpenTunnel() {
  if (process.env.RENDER_SKIP_MYSQL_TUNNEL === '1') return false;
  if (!process.env.RENDER) return false;
  return Boolean(SSH_PASSWORD);
}

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port }, () => {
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

function waitForPort(port, timeoutMs) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      if (await portOpen(port)) {
        resolve();
        return;
      }
      if (Date.now() - started > timeoutMs) {
        reject(new Error(`A MySQL tunnel nem nyílt meg időben: 127.0.0.1:${port}`));
        return;
      }
      setTimeout(tick, 150);
    };
    tick();
  });
}

function startSshTunnel() {
  const { Client } = require('ssh2');
  let conn = null;
  let server = null;
  let closed = false;
  let reconnectTimer = null;

  const listenLocal = () =>
    new Promise((resolve, reject) => {
      if (server) {
        resolve();
        return;
      }
      server = net.createServer((socket) => {
        if (!conn) {
          socket.destroy();
          return;
        }
        conn.forwardOut(
          socket.remoteAddress || '127.0.0.1',
          socket.remotePort || 0,
          '127.0.0.1',
          3306,
          (err, stream) => {
            if (err) {
              socket.destroy();
              return;
            }
            socket.pipe(stream);
            stream.pipe(socket);
            socket.on('error', () => stream.destroy());
            stream.on('error', () => socket.destroy());
          }
        );
      });
      server.on('error', reject);
      server.listen(TUNNEL_PORT, '127.0.0.1', () => resolve());
    });

  const connect = () =>
    new Promise((resolve, reject) => {
      const client = new Client();
      let settled = false;
      client
        .on('ready', async () => {
          conn = client;
          try {
            await listenLocal();
            if (!settled) {
              settled = true;
              resolve();
            }
          } catch (err) {
            if (!settled) {
              settled = true;
              reject(err);
            }
          }
        })
        .on('error', (err) => {
          if (!settled) {
            settled = true;
            reject(err);
          } else {
            console.error('SSH tunnel hiba:', err.message);
          }
        })
        .on('close', () => {
          if (conn === client) conn = null;
          if (closed) return;
          console.error('SSH tunnel megszakadt, újracsatlakozás…');
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => {
            connect().catch((err) => console.error('SSH újracsatlakozás sikertelen:', err.message));
          }, 1500);
        })
        .connect({
          host: SSH_HOST,
          port: 22,
          username: SSH_USER,
          password: SSH_PASSWORD,
          readyTimeout: 20000,
          keepaliveInterval: 15000,
          keepaliveCountMax: 4,
        });
    });

  return {
    async start() {
      if (await portOpen(TUNNEL_PORT)) {
        console.log(`MySQL tunnel már fut: 127.0.0.1:${TUNNEL_PORT}`);
        return;
      }
      console.log(`SSH tunnel: ${SSH_USER}@${SSH_HOST} → 127.0.0.1:${TUNNEL_PORT}`);
      await connect();
      await waitForPort(TUNNEL_PORT, 20000);
      console.log('MySQL tunnel kész.');
    },
    stop() {
      closed = true;
      clearTimeout(reconnectTimer);
      try { server?.close(); } catch { /* */ }
      try { conn?.end(); } catch { /* */ }
    },
  };
}

function startApi() {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'api-server.js')], {
    stdio: 'inherit',
    env: process.env,
  });
  const shutdown = (signal) => {
    if (!child.killed) child.kill(signal);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  child.on('exit', (code, signal) => {
    if (signal) process.exit(1);
    process.exit(code ?? 1);
  });
  return child;
}

async function main() {
  let tunnel = null;
  if (shouldOpenTunnel()) {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL hiányzik a Render környezeti változók közül.');
    }
    tunnel = startSshTunnel();
    await tunnel.start();
    process.env.DATABASE_URL = rewriteDatabaseUrlToTunnel(process.env.DATABASE_URL);
  } else if (process.env.RENDER) {
    console.error('FIGYELEM: Renderen SSH_PASSWORD nélkül a Rackhost MySQL nem érhető el.');
  }

  const child = startApi();
  const stopTunnel = () => tunnel?.stop();
  child.on('exit', stopTunnel);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { rewriteDatabaseUrlToTunnel, shouldOpenTunnel };
