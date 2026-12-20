// tools/validate.js — проверка уровней: формат, старт, достижимость золота и выхода.
// Запуск: node tools/validate.js
'use strict';
const path = require('path');
const LR = require(path.join(__dirname, '..', 'js', 'rules.js'));
const LEVELS = require(path.join(__dirname, '..', 'js', 'levels.js'));
let ARENAS = [];
try { ARENAS = require(path.join(__dirname, '..', 'js', 'arenas.js')); } catch (e) { ARENAS = []; }

const { COLS, ROWS, T } = LR;

const AIR = 1000;
const key = (c, r, air) => r * COLS + c + (air ? AIR : 0);

function bfs(grid, start) {
  const seen = new Set([key(start.c, start.r, false)]);
  const q = [{ c: start.c, r: start.r, air: false }];
  while (q.length) {
    const cur = q.shift();
    for (const n of LR.neighbors(grid, cur.c, cur.r, cur.air)) {
      const k = key(n.c, n.r, n.air);
      if (!seen.has(k)) { seen.add(k); q.push(n); }
    }
  }
  return seen;
}
const reached = (seen, c, r) => seen.has(key(c, r, false)) || seen.has(key(c, r, true));

// Клетки, из которых можно дойти до цели (ловушки: зашёл — не вышел).
function canReach(grid, tc, tr) {
  const rev = new Map();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const air of [false, true]) {
        const from = key(c, r, air);
        for (const n of LR.neighbors(grid, c, r, air)) {
          const to = key(n.c, n.r, n.air);
          if (!rev.has(to)) rev.set(to, []);
          rev.get(to).push(from);
        }
      }
    }
  }
  const start = [key(tc, tr, false), key(tc, tr, true)];
  const seen = new Set(start);
  const q = start.slice();
  while (q.length) {
    const cur = q.shift();
    for (const p of (rev.get(cur) || [])) {
      if (!seen.has(p)) { seen.add(p); q.push(p); }
    }
  }
  return seen;
}

let bad = 0;
LEVELS.concat(ARENAS).forEach((lv, i) => {
  const errs = [];
  if (lv.map.length !== ROWS) errs.push(`строк ${lv.map.length}, надо ${ROWS}`);
  lv.map.forEach((row, r) => {
    if (row.length !== COLS) errs.push(`строка ${r}: длина ${row.length}, надо ${COLS}`);
    const badCh = [...new Set([...row].filter((ch) => LR.CHARS[ch] === undefined))];
    if (badCh.length) errs.push(`строка ${r}: неизвестные символы ${badCh.join('')}`);
  });
  if (errs.length) { console.log(`#${i + 1} ${lv.name}: ` + errs.join('; ')); bad++; return; }

  const grid = LR.parseMap(lv.map);
  const at = (c, r) => LR.tileAt(grid, c, r);

  // выход
  if (at(lv.exit[0], lv.exit[1]) !== T.EXIT) errs.push(`выход не в клетке EXIT (${lv.exit})`);

  // нижний ряд — сплошной пол: иначе герой стоит на кромке поля и рисуется «обрезанным»
  if (/[^#]/.test(lv.map[ROWS - 1])) errs.push(`нижний ряд не пол: "${lv.map[ROWS - 1]}"`);

  // старт игрока
  const pt = at(lv.player[0], lv.player[1]);
  if (LR.isBrickOrStone(pt) || pt === T.EXIT) errs.push(`игрок в стене (${lv.player})`);
  if (!LR.supportedAt(grid, lv.player[0], lv.player[1])) errs.push('под игроком пусто (упадёт)');

  // враги
  lv.enemies.forEach((e, k) => {
    const t = at(e[0], e[1]);
    if (LR.isBrickOrStone(t) || t === T.EXIT) errs.push(`враг ${k} в стене (${e})`);
  });

  // достижимость и ловушки (всё, что можно подобрать)
  const seen = bfs(grid, { c: lv.player[0], r: lv.player[1] });
  const back = canReach(grid, lv.exit[0], lv.exit[1]);
  const found = { [T.GOLD]: [], [T.GEM]: [], [T.KEY]: [], [T.CHEST]: [], [T.HEART]: [] };
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const t = at(c, r);
      if (found[t]) found[t].push([c, r]);
    }
  }
  const all = [].concat(found[T.GOLD], found[T.GEM], found[T.KEY], found[T.CHEST], found[T.HEART]);
  const lost = all.filter(([c, r]) => !reached(seen, c, r));
  if (lost.length) errs.push(`недостижимые предметы: ${JSON.stringify(lost)}`);
  if (!reached(seen, lv.exit[0], lv.exit[1])) errs.push('выход недостижим');
  const traps = all.filter(([c, r]) => !reached(back, c, r));
  if (traps.length) errs.push(`предмет в ловушке (нет выхода к люку): ${JSON.stringify(traps)}`);
  if (!reached(back, lv.player[0], lv.player[1])) errs.push('со старта нет пути к выходу');

  const ok = errs.length === 0;
  if (!ok) bad++;
  console.log(
    `#${String(i + 1).padStart(2)} ${lv.name.padEnd(12)} ` +
    `золото:${found[T.GOLD].length} самоцвет:${found[T.GEM].length} ключ:${found[T.KEY].length} ` +
    `сундук:${found[T.CHEST].length} сердце:${found[T.HEART].length} врагов:${lv.enemies.length} ` +
    `клеток:${seen.size} ${ok ? 'OK' : 'ОШИБКИ: ' + errs.join('; ')}`
  );
});

console.log(bad ? `\nПроблемных уровней: ${bad}` : '\nВсе уровни в порядке.');
process.exit(bad ? 1 : 0);
