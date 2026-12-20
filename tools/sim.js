// tools/sim.js — прогон движка без браузера: бот проходит уровни, проверка механик.
// Запуск: node tools/sim.js
'use strict';
const path = require('path');

global.window = global;
require(path.join(__dirname, '..', 'js', 'rules.js'));       // LR -> globalThis
global.LEVELS = require(path.join(__dirname, '..', 'js', 'levels.js'));
require(path.join(__dirname, '..', 'js', 'engine.js'));      // LRGame -> global

const LR = global.LR, G = global.LRGame, T = LR.T;
const COLS = LR.COLS, ROWS = LR.ROWS;

const EMPTY_INPUT = { left: false, right: false, up: false, down: false, digL: false, digR: false, use: false, dyn: false, laser: false };

function findPath(fromC, fromR, fromAir, toC, toR) {
  const g = new Uint8Array(G.grid);
  if (!G.exitOpen) g[G.exitCell.r * COLS + G.exitCell.c] = T.BRICK;
  const N = COLS * ROWS * 2;
  const dist = new Float32Array(N).fill(1e9);
  const prev = new Int32Array(N).fill(-1);
  const done = new Uint8Array(N);
  const start = (fromR * COLS + fromC) * 2 + (fromAir ? 1 : 0);
  dist[start] = 0;
  const heap = [start];
  while (heap.length) {
    let bi = 0;
    for (let i = 1; i < heap.length; i++) if (dist[heap[i]] < dist[heap[bi]]) bi = i;
    const cur = heap.splice(bi, 1)[0];
    if (done[cur]) continue;
    done[cur] = 1;
    const ci = cur >> 1, cc = ci % COLS, cr = Math.floor(ci / COLS);
    if (cc === toC && cr === toR) break;
    for (const n of LR.neighbors(g, cc, cr, !!(cur & 1))) {
      const ni = (n.r * COLS + n.c) * 2 + (n.air ? 1 : 0);
      const nd = dist[cur] + n.cost;
      if (nd < dist[ni]) { dist[ni] = nd; prev[ni] = cur; heap.push(ni); }
    }
  }
  const gi = (toR * COLS + toC) * 2;
  let goal = -1, gd = 1e9;
  if (dist[gi] < gd) { gd = dist[gi]; goal = gi; }
  if (dist[gi + 1] < gd) { gd = dist[gi + 1]; goal = gi + 1; }
  if (goal < 0 || gd >= 1e9) return null;
  const out = [];
  let c2 = goal;
  while (c2 !== -1 && c2 !== start) {
    const ci = c2 >> 1;
    out.push({ c: ci % COLS, r: Math.floor(ci / COLS), air: !!(c2 & 1) });
    c2 = prev[c2];
  }
  const path2 = out.reverse();
  if (path2.length && Math.abs(path2[0].c - fromC) + Math.abs(path2[0].r - fromR) !== 1) {
    console.log('BROKEN PATH', { fromC, fromR, fromAir, toC, toR, head: path2.slice(0, 3), tail: path2.slice(-3) });
  }
  return { path: path2, cost: gd };
}

function targetCells() {
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (LR.isCollect(G.grid[r * COLS + c])) out.push([c, r]);
  }
  return out;
}

// ---------- бот ----------
function botInput() {
  const p = G.player;
  const c = Math.floor((p.x + 8) / 16), r = Math.floor((p.y + 8) / 16);
  const air = (p.state === 'fall');
  if (p.state !== 'idle' && !air) return EMPTY_INPUT;
  if (!air) {
    const g = new Uint8Array(G.grid);
    if (!G.exitOpen) g[G.exitCell.r * COLS + G.exitCell.c] = T.BRICK;
    if (!LR.supportedAt(g, c, r)) return EMPTY_INPUT;   // сейчас сорвёмся в падение — ждём
  }

  let best = null;
  const targets = targetCells();
  if (targets.length) {
    for (const [gc, gr] of targets) {
      const res = findPath(c, r, air, gc, gr);
      if (res && (!best || res.cost < best.cost)) best = res;
    }
  } else {
    best = findPath(c, r, air, G.exitCell.c, G.exitCell.r);
  }
  if (!best || !best.path.length) return EMPTY_INPUT;
  botInput.last = best.path.slice(0, 6).map(s => `${s.c},${s.r}${s.air ? '^' : ''}`).join(' → ');
  const nxt = best.path[0];
  const inp = Object.assign({}, EMPTY_INPUT);
  if (nxt.r === r) {
    if (nxt.c > c) inp.right = true; else if (nxt.c < c) inp.left = true;
  } else if (nxt.r < r) {
    if (!air) inp.up = true;
  } else {
    inp.down = true;
  }
  return inp;
}

const DEBUG = process.env.DEBUG === '1';
const STRESS = process.env.STRESS === '1';

// стресс: случайный ввод при живых врагах — движок не должен падать
function stressLevel(idx, frames) {
  G.loadLevel(idx);
  G.inv.pickaxe = true; G.inv.helmet = 1; G.inv.dynamite = 1; G.inv.laser = 1; G.inv.boots = true;
  let t = 0, deaths = 0, wins = 0;
  const dirs = ['left', 'right', 'up', 'down'];
  while (t < frames) {
    const inp = Object.assign({}, EMPTY_INPUT);
    if (Math.random() < 0.7) inp[dirs[Math.floor(Math.random() * 4)]] = true;
    if (Math.random() < 0.05) inp.digL = true;
    if (Math.random() < 0.05) inp.digR = true;
    if (Math.random() < 0.03) inp.use = true;
    if (Math.random() < 0.01) inp.dyn = true;
    if (Math.random() < 0.01) inp.laser = true;
    G.update(inp);
    G.time++; t++;
    if (G.state === 'dead') { deaths++; G.afterDeath(); if (G.state === 'gameover') { G.lives = 3; G.loadLevel(idx); } }
    else if (G.state === 'clear') { wins++; G.loadLevel(idx); }
  }
  return { deaths, wins };
}

function runLevel(idx, frames) {
  G.loadLevel(idx);
  G.enemies.length = 0;                          // проверяем проходимость без врагов
  let t = 0, cleared = false;
  const log = [];
  while (t < frames && G.state === 'play') {
    const inp = botInput();
    if (DEBUG) {
      const p = G.player;
      if (t % 100 === 0) {
        log.push(`== ${t} клетка ${Math.floor((p.x + 8) / 16)},${Math.floor((p.y + 8) / 16)} ` +
          `${p.state} золото ${G.goldTaken} путь ${botInput.last || '-'}`);
      }
    }
    G.update(inp);
    G.time++;
    t++;
    if (G.state === 'clear') { cleared = true; break; }
  }
  if (DEBUG) console.log(log.slice(-45).join('\n'));
  return { cleared, frames: t, state: G.state, gold: G.goldTaken, goldTotal: G.goldTotal, p: G.player.state };
}

// ---------- прогон ----------
if (STRESS) {
  for (let i = 0; i < LEVELS.length; i++) {
    const r = stressLevel(i, 20000);
    console.log(`#${String(i + 1).padStart(2)} ${LEVELS[i].name.padEnd(13)} смертей ${r.deaths} прохождений ${r.wins} — без сбоев`);
  }
  console.log('\nСтресс-тест пройден.');
  process.exit(0);
}

let ok = 0, bad = 0;
for (let i = 0; i < LEVELS.length; i++) {
  if (process.env.LEVEL && Number(process.env.LEVEL) !== i) continue;
  const r = runLevel(i, 6000);
  console.log(`#${String(i + 1).padStart(2)} ${LEVELS[i].name.padEnd(13)} ` +
    `золото ${r.gold}/${r.goldTotal} кадров ${String(r.frames).padStart(5)} ` +
    (r.cleared ? 'ПРОЙДЕН' : `ЗАСТРЯЛ (состояние ${r.state}, игрок ${r.p})`));
  if (r.cleared) ok++; else bad++;
}
console.log(bad ? `\nНе пройдено: ${bad}` : '\nВсе уровни пройдены ботом.');
process.exit(bad ? 1 : 0);
