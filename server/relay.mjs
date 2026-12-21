// server/relay.mjs — сервер игры: раздаёт статику (index.html, js/, style.css) и
// держит релей онлайн-дуэли на время. Без зависимостей: только node:http.
// Запуск: node server/relay.mjs  (порт 8787, или PORT=…)
// Компьютер: http://127.0.0.1:8787/
// Телефон (та же Wi-Fi): http://<адрес компьютера>:8787/ — адрес печатается при старте.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT || 8787);
const TTL = 30 * 60 * 1000;
const rooms = new Map();   // code -> { arena, created, results: [] }

// ---- статика игры (корень проекта = папка над server/) ----
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};
function serveStatic(req, res, pathname) {
  let rel = '';
  try { rel = decodeURIComponent(pathname); } catch { rel = pathname; }
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.resolve(ROOT, '.' + rel);
  if (!file.startsWith(ROOT + path.sep) && file !== ROOT) {
    return json(res, 403, { ok: false, error: 'нельзя' });
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return json(res, 404, { ok: false, error: 'не найдено' });
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // без похожих 0/O/1/I
function newCode() {
  for (;;) {
    let c = '';
    const b = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) c += ALPHABET[b[i] % ALPHABET.length];
    if (!rooms.has(c)) return c;
  }
}
function cleanup() {
  const now = Date.now();
  for (const [k, r] of rooms) if (now - r.created > TTL) rooms.delete(k);
}
setInterval(cleanup, 60 * 1000).unref?.();

function json(res, code, body) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 4096) req.destroy(); });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch { resolve({}); } });
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return json(res, 200, { ok: true, rooms: rooms.size });
  }

  if (req.method === 'POST' && url.pathname === '/api/room') {
    const body = await readBody(req);
    const arena = Math.max(0, Math.min(Number(body.arena) || 0, 9));
    const code = newCode();
    rooms.set(code, { arena, created: Date.now(), results: [] });
    return json(res, 200, { ok: true, code, arena });
  }

  const m = url.pathname.match(/^\/api\/room\/([A-Z0-9]{4})(?:\/(join|result))?$/);
  if (m) {
    const code = m[1];
    const room = rooms.get(code);
    if (!room) return json(res, 404, { ok: false, error: 'комната не найдена' });
    const action = m[2];

    if (req.method === 'POST' && action === 'join') {
      if (room.results.length >= 2) return json(res, 409, { ok: false, error: 'комната заполнена' });
      room.joined = true;
      return json(res, 200, { ok: true, code, arena: room.arena, players: room.results.length });
    }

    if (req.method === 'POST' && action === 'result') {
      const body = await readBody(req);
      const t = Number(body.time);
      if (!isFinite(t) || t < 60) return json(res, 400, { ok: false, error: 'нужно время в кадрах (не меньше 60)' });
      if (room.results.length >= 2) return json(res, 409, { ok: false, error: 'результаты уже есть' });
      room.results.push(Math.round(t));
      return json(res, 200, { ok: true, results: room.results });
    }

    if (req.method === 'GET') {
      return json(res, 200, {
        ok: true, code, arena: room.arena, results: room.results, joined: !!room.joined,
        winner: room.results.length === 2 ? (room.results[0] <= room.results[1] ? 1 : 2) : 0
      });
    }
  }

  // всё, что не /api/… и не /api/room/… — отдаём как статику игры
  if (req.method === 'GET' || req.method === 'HEAD') {
    return serveStatic(req, res, url.pathname);
  }

  json(res, 404, { ok: false, error: 'неизвестный запрос' });
});

server.listen(PORT, () => {
  console.log('Lode Runner: Armory — сервер игры');
  console.log('  компьютер:  http://127.0.0.1:' + PORT + '/');
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const ni of nets[name] || []) {
      if (ni.family === 'IPv4' && !ni.internal) {
        console.log('  телефон (та же Wi-Fi): http://' + ni.address + ':' + PORT + '/');
      }
    }
  }
});

