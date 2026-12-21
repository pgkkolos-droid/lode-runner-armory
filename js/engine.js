// js/engine.js — движок игры: игрок, враги, копание, добыча, выход, магазин.
(function (root) {
  'use strict';

  var CELL = LR.CELL, COLS = LR.COLS, ROWS = LR.ROWS, T = LR.T;

  // Скорость в пикселях за кадр (60 Гц): клетка = 16 px, значит 1.0 = 16 кадров на клетку.
  // Медленнее, чем в v1 (было 1.3): герой ходит, а не летает.
  var SPEED = 1.0, CLIMB_SPEED = 0.9, FALL_G = 0.45, FALL_MAX = 5.0;
  // v3 (проще): враги чуть медленнее героя (было 0.78 / 0.8) и позже просыпаются
  var ENEMY_SPEED = 0.72, ENEMY_CLIMB = 0.72, KNOCK_SPEED = 2.2;
  var WAKE_BASE = 180, WAKE_STEP = 70;   // пауза перед пробуждением врага, кадров (3 с + 1.2 с на каждого следующего)
  var DIG_FRAMES = 14, HOLE_LIFE = 420, PIT_FRAMES = 26;
  var STUN_FRAMES = 240, PICK_COOLDOWN = 90;
  var PICK_REACH = 21, PICK_BACK = 5, PICK_VERT = 11;
  var LEVEL_BONUS = 50;
  var START_LIVES = 3;

  // Награды за добычу. coins/points уходят в кошелёк только после прохождения уровня.
  var REWARD = {
    gold:  { coins: 6,  points: 10 },
    gem:   { coins: 18, points: 25 },
    key:   { coins: 0,  points: 20 },
    chest: { coins: 30, points: 40 },
    heart: { coins: 0,  points: 10, life: 1 }
  };
  var REWARD_BY_TILE = {};
  REWARD_BY_TILE[T.GOLD] = 'gold';
  REWARD_BY_TILE[T.GEM] = 'gem';
  REWARD_BY_TILE[T.KEY] = 'key';
  REWARD_BY_TILE[T.CHEST] = 'chest';
  REWARD_BY_TILE[T.HEART] = 'heart';

  var G = {
    state: 'title',              // title | play | dead | clear | gameover
    levelIndex: 0,
    grid: null, holes: null,
    exitCell: { c: 0, r: 0 }, exitOpen: false,
    player: null, enemies: [],
    goldTotal: 0, goldLeft: 0, goldTaken: 0,
    gemTotal: 0, gemLeft: 0, gemTaken: 0,
    keyTotal: 0, keyLeft: 0, keyTaken: 0,
    chestTotal: 0, chestTaken: 0,
    heartTotal: 0, heartTaken: 0,
    score: 0, coins: 0, lives: START_LIVES,
    levelCoins: 0, levelPoints: 0,
    inv: { pickaxe: false, helmet: 0, dynamite: 0, laser: 0, boots: false },
    effects: [], events: [],
    banner: null, shake: 0,
    time: 0, levelTime: 0, deathT: 0,
    levelDeaths: 0,           // смертей на текущем уровне (для ★★ «без смертей»)
    runOpts: null,            // опции забега: апгрейды, модификаторы дня
    pool: null,               // откуда брать карты: LEVELS (кампания) или ARENAS (гонка)
    speedMul: 1,              // множитель скорости врагов (модификатор «быстрые»)
    lastSummary: null
  };

  // ---------- клетки ----------
  function inBounds(c, r) { return c >= 0 && c < COLS && r >= 0 && r < ROWS; }
  function tileAt(c, r) { return inBounds(c, r) ? G.grid[r * COLS + c] : -1; }
  function isSolid(c, r) {
    if (!inBounds(c, r)) return true;
    var t = G.grid[r * COLS + c];
    if (t === T.BRICK || t === T.STONE) return true;
    if (t === T.EXIT && !G.exitOpen) return true;
    return false;
  }
  function cellX(x) { return Math.floor((x + 8) / CELL); }
  function cellY(y) { return Math.floor((y + 8) / CELL); }
  function supportedAt(x, y) {
    var c = cellX(x), r = cellY(y);
    var t = tileAt(c, r);
    if (t === T.LADDER || t === T.ROPE) return true;
    return isSolid(c, r + 1);
  }
  function holeAt(c, r) { return G.holes.has(r * COLS + c); }

  // сколько обязательных предметов ещё лежит на уровне
  G.needLeft = function () { return G.goldLeft + G.gemLeft + G.keyLeft; };
  // что ещё можно подобрать (для бота и подсказок)
  G.collectLeft = function () {
    var n = G.goldLeft + G.gemLeft + G.keyLeft + (G.chestTotal - G.chestTaken) + (G.heartTotal - G.heartTaken);
    return n;
  };
  G.collectibles = function () {
    var out = [];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        if (LR.isCollect(G.grid[r * COLS + c])) out.push({ c: c, r: r, t: G.grid[r * COLS + c] });
      }
    }
    return out;
  };

  // ---------- запуск / загрузка уровня ----------
  // opts: { start, upgrades, lives, speedMul, noItems, fuse }
  //   start     — с какой главы начать (0..9)
  //   upgrades  — постоянные апгрейды из сохранения: pickaxe, boots, lives1, lives2, pocket, fuse, lamp
  //   lives     — жёстко задать число жизней (модификатор дня)
  //   speedMul  — множитель скорости врагов (модификатор дня)
  //   noItems   — без снаряжения (модификатор дня «голыми руками»)
  //   coinMul   — множитель монет за уровень (модификатор дня «золотая смена»)
  G.startRun = function (opts) {
    opts = opts || {};
    var up = opts.upgrades || {};
    G.score = 0; G.coins = 0;
    var lives = START_LIVES + (up.lives1 ? 1 : 0) + (up.lives2 ? 1 : 0);
    if (opts.lives) lives = opts.lives;
    G.lives = lives;
    G.inv = { pickaxe: false, helmet: 0, dynamite: 0, laser: 0, boots: false };
    if (!opts.noItems) {
      if (up.pickaxe) G.inv.pickaxe = true;
      if (up.boots) G.inv.boots = true;
      if (up.pocket) G.inv.dynamite = 1;
    }
    G.runOpts = opts;
    G.speedMul = opts.speedMul || 1;
    G.coinMul = opts.coinMul || 1;
    G.lastSummary = null;
    G.levelDeaths = 0;
    G.pool = opts.pool || null;
    var pool = G.pool || LEVELS;
    G.levelIndex = Math.max(0, Math.min(opts.start || 0, pool.length - 1));
    G.loadLevel(G.levelIndex);
  };

  G.loadLevel = function (idx) {
    var lv = (G.pool || LEVELS)[idx];
    G.levelIndex = idx;
    G.grid = LR.parseMap(lv.map);
    G.holes = new Map();
    G.exitCell = { c: lv.exit[0], r: lv.exit[1] };
    G.exitOpen = false;
    G.goldTotal = G.gemTotal = G.keyTotal = G.chestTotal = G.heartTotal = 0;
    for (var i = 0; i < G.grid.length; i++) {
      var t = G.grid[i];
      if (t === T.GOLD) G.goldTotal++;
      else if (t === T.GEM) G.gemTotal++;
      else if (t === T.KEY) G.keyTotal++;
      else if (t === T.CHEST) G.chestTotal++;
      else if (t === T.HEART) G.heartTotal++;
    }
    G.goldLeft = G.goldTotal; G.gemLeft = G.gemTotal; G.keyLeft = G.keyTotal;
    G.goldTaken = G.gemTaken = G.keyTaken = G.chestTaken = G.heartTaken = 0;
    G.levelCoins = 0; G.levelPoints = 0;
    G.time = 0; G.levelTime = 0;
    G.effects = []; G.events = [];
    G.banner = null; G.shake = 0;
    G.player = {
      x: lv.player[0] * CELL, y: lv.player[1] * CELL, dir: 1,
      state: 'idle', vy: 0, anim: 0, climbDir: 0,
      digT: 0, digC: 0, digR: 0, pitT: 0,
      invuln: 70, cd: 0, swing: 0, tc: lv.player[0], tr: lv.player[1]
    };
    G.enemies = lv.enemies.map(function (e, k) {
      return {
        x: e[0] * CELL, y: e[1] * CELL, dir: 1, state: 'idle', vy: 0,
        stunT: 0, wake: (lv.wake || WAKE_BASE) + k * WAKE_STEP, path: null, pathT: 0,
        tc: e[0], tr: e[1], anim: 0, deadT: 0, knockFrom: 0
      };
    });
    G.state = 'play';
  };

  G.afterDeath = function () {
    G.lives--;
    // собранные за уровень монеты не сгорают: половина возвращается в кошелёк
    if (G.levelCoins > 0) G.coins += Math.floor(G.levelCoins * (G.coinMul || 1) / 2);
    if (G.lives <= 0) { G.state = 'gameover'; return 'gameover'; }
    G.loadLevel(G.levelIndex);
    return 'retry';
  };

  G.finishLevel = function () {
    var coins = Math.round(G.levelCoins * (G.coinMul || 1));
    var pts = G.levelPoints + LEVEL_BONUS;
    G.coins += coins; G.score += pts;
    var allGot = G.goldTaken === G.goldTotal && G.gemTaken === G.gemTotal && G.keyTaken === G.keyTotal &&
      G.chestTaken === G.chestTotal && G.heartTaken === G.heartTotal;
    G.lastSummary = {
      levelIndex: G.levelIndex,
      gold: G.goldTaken, goldTotal: G.goldTotal,
      gem: G.gemTaken, gemTotal: G.gemTotal,
      key: G.keyTaken, keyTotal: G.keyTotal,
      chest: G.chestTaken, heart: G.heartTaken,
      coins: coins, points: pts, totalCoins: G.coins, score: G.score,
      time: G.levelTime, deaths: G.levelDeaths, allGot: allGot
    };
    return G.lastSummary;
  };

  G.nextLevel = function () {
    if (G.levelIndex + 1 >= (G.pool || LEVELS).length) { G.state = 'gameover'; return 'win'; }
    G.levelDeaths = 0;
    G.loadLevel(G.levelIndex + 1);
    return 'next';
  };

  // ---------- магазин ----------
  G.SHOP = [
    { id: 'pickaxe', name: 'Кирка', price: 25, desc: 'Пробел — удар вперёд: отбрасывает и глушит врага на 4 с' },
    { id: 'helmet', name: 'Каска', price: 18, desc: 'Одно касание врага — каска ломается, враг замирает' },
    { id: 'dynamite', name: 'Динамит', price: 30, desc: 'Клавиша D — взрыв 5×5, враги в зоне гибнут' },
    { id: 'laser', name: 'Луч', price: 50, desc: 'Клавиша L — луч на 5 клеток вперёд' },
    { id: 'boots', name: 'Сапоги', price: 28, desc: 'Своя яма больше не убивает' },
    { id: 'charm', name: 'Амулет', price: 45, desc: '+1 жизнь' }
  ];

  G.hasItem = function (id) {
    if (id === 'pickaxe') return G.inv.pickaxe;
    if (id === 'boots') return G.inv.boots;
    if (id === 'helmet') return G.inv.helmet > 0;
    if (id === 'dynamite') return G.inv.dynamite > 0;
    if (id === 'laser') return G.inv.laser > 0;
    return false;
  };
  G.countItem = function (id) {
    if (id === 'helmet') return G.inv.helmet;
    if (id === 'dynamite') return G.inv.dynamite;
    if (id === 'laser') return G.inv.laser;
    return 0;
  };

  G.buy = function (id) {
    var item = null;
    for (var i = 0; i < G.SHOP.length; i++) if (G.SHOP[i].id === id) item = G.SHOP[i];
    if (!item) return { ok: false, reason: 'нет такого товара' };
    if ((id === 'pickaxe' && G.inv.pickaxe) || (id === 'boots' && G.inv.boots)) {
      return { ok: false, reason: 'уже куплено' };
    }
    if (G.coins < item.price) return { ok: false, reason: 'не хватает монет' };
    G.coins -= item.price;
    if (id === 'pickaxe') G.inv.pickaxe = true;
    else if (id === 'boots') G.inv.boots = true;
    else if (id === 'helmet') G.inv.helmet++;
    else if (id === 'dynamite') G.inv.dynamite++;
    else if (id === 'laser') G.inv.laser++;
    else if (id === 'charm') G.lives++;
    G.events.push({ type: 'buy' });
    return { ok: true };
  };

  // ---------- главный шаг (60 Гц) ----------
  G.update = function (inp) {
    G.time++;
    if (G.shake > 0) G.shake--;
    if (G.banner) { G.banner.t--; if (G.banner.t <= 0) G.banner = null; }
    for (var i = G.effects.length - 1; i >= 0; i--) {
      G.effects[i].t--;
      if (G.effects[i].t <= 0) G.effects.splice(i, 1);
    }
    if (G.state === 'dead') { G.deathT--; return; }
    if (G.state !== 'play') return;

    G.levelTime++;
    updatePlayer(inp);
    updateEnemies();
    updateHoles();
    checkContacts();
  };

  // ---------- игрок ----------
  function updatePlayer(inp) {
    var p = G.player;
    if (p.state === 'dead' || p.state === 'win') return;
    if (p.invuln > 0) p.invuln--;
    if (p.cd > 0) p.cd--;
    if (p.swing > 0) p.swing--;
    p.anim++;

    if (p.state === 'dig') {
      p.digT--;
      if (p.digT <= 0) finishDig(p);
      return;
    }
    if (p.state === 'pit') {
      p.pitT--;
      if (p.pitT <= 0) escapePit(p);
      return;
    }
    if (p.state === 'climb') { stepClimb(p, inp); return; }
    if (p.state === 'fall') {
      if (inp.left) { p.dir = -1; walk(p, -1); }
      else if (inp.right) { p.dir = 1; walk(p, 1); }
      stepFall(p, true);
      return;
    }

    // стоим на месте
    if (inp.digL) tryDig(p, -1);
    if (inp.digR) tryDig(p, 1);
    if (p.state === 'dig') return;

    if (inp.use) useWeapon(p, 'pick');
    if (inp.dyn) useWeapon(p, 'dyn');
    if (inp.laser) useWeapon(p, 'laser');

    if (inp.left) { p.dir = -1; walk(p, -1); }
    else if (inp.right) { p.dir = 1; walk(p, 1); }

    if (inp.up) { if (startClimb(p, -1)) return; }
    else if (inp.down) { if (startClimb(p, 1)) return; }

    if (!supportedAt(p.x, p.y)) { p.state = 'fall'; p.vy = 0; return; }

    pickCell(p);
  }

  function walk(p, dir) {
    var nx = p.x + dir * SPEED;
    var edge = dir > 0 ? nx + CELL - 0.01 : nx;
    var cEdge = Math.floor(edge / CELL);
    var r = cellY(p.y);
    if (isSolid(cEdge, r)) return false;
    p.x = nx;
    return true;
  }

  function startClimb(p, dirY) {
    var c = cellX(p.x), r = cellY(p.y);
    if (dirY < 0) {
      var t = tileAt(c, r - 1);
      if (t === T.LADDER || (t === T.EXIT && G.exitOpen)) {
        p.x = c * CELL; p.tc = c; p.tr = r - 1;
        p.state = 'climb'; p.climbDir = -1;
        return true;
      }
      return false;
    }
    var t2 = tileAt(c, r + 1);
    if (t2 === T.LADDER) {
      p.x = c * CELL; p.tc = c; p.tr = r + 1;
      p.state = 'climb'; p.climbDir = 1;
      return true;
    }
    var here = tileAt(c, r);
    if (here === T.ROPE && !isSolid(c, r + 1)) {   // спрыгнуть с каната вниз
      p.state = 'fall'; p.vy = 0; p.dropY = p.y; return true;
    }
    if (here === T.LADDER && !isSolid(c, r + 1)) {
      // падаем с лестницы: dropY не даёт сразу «приземлиться» на ту же клетку лестницы
      p.state = 'fall'; p.vy = 0; p.dropY = p.y; return true;
    }
    return false;
  }

  function stepClimb(p, inp) {
    var ty = p.tr * CELL;
    var d = ty > p.y ? 1 : (ty < p.y ? -1 : 0);
    if (d === 0) { p.state = 'idle'; return; }
    var ny = p.y + d * CLIMB_SPEED;
    if ((d > 0 && ny >= ty) || (d < 0 && ny <= ty)) {
      p.y = ty;
      p.state = 'idle';
      pickCell(p);
      if (G.state !== 'play') return;
      if (d < 0 && inp.up) startClimb(p, -1);
      else if (d > 0 && inp.down) startClimb(p, 1);
      return;
    }
    p.y = ny;
  }

  // падение (и игрока, и врагов)
  function stepFall(e, isPlayer) {
    e.vy = Math.min(e.vy + FALL_G, FALL_MAX);
    var ny = e.y + e.vy;
    var c = cellX(e.x), r = cellY(ny);
    var t = tileAt(c, r);
    // прыжок с каната или падение с лестницы: свою клетку пролетаем насквозь
    var skip = (e.dropY !== undefined && e.dropY === r * CELL);
    if ((t === T.LADDER || t === T.ROPE) && !skip) {
      e.y = r * CELL; e.vy = 0; e.state = 'idle'; e.dropY = -1;
      if (isPlayer) pickCell(e);
      return;
    }
    if (isSolid(c, r + 1)) {
      e.y = r * CELL; e.vy = 0; e.state = 'idle'; e.dropY = -1;
      if (isPlayer) pickCell(e);
      return;
    }
    e.y = ny;
    if (isPlayer) touchCell(e);
    if (e.y > (ROWS - 1) * CELL) {
      e.y = (ROWS - 1) * CELL; e.vy = 0; e.state = 'idle';
      if (isPlayer) pickCell(e);
    }
  }

  // ---------- добыча ----------
  function collectAt(c, r, t) {
    var kind = REWARD_BY_TILE[t];
    if (!kind) return false;
    var rw = REWARD[kind];
    G.grid[r * COLS + c] = T.EMPTY;
    G.levelCoins += rw.coins;
    G.levelPoints += rw.points;
    if (kind === 'gold') { G.goldLeft--; G.goldTaken++; G.events.push({ type: 'gold' }); }
    else if (kind === 'gem') { G.gemLeft--; G.gemTaken++; G.events.push({ type: 'gem' }); }
    else if (kind === 'key') { G.keyLeft--; G.keyTaken++; G.events.push({ type: 'key' }); }
    else if (kind === 'chest') { G.chestTaken++; G.events.push({ type: 'chest' }); }
    else if (kind === 'heart') {
      G.heartTaken++; G.lives += rw.life;
      G.effects.push({ type: 'heal', x: c * CELL, y: r * CELL, t: 26 });
      G.events.push({ type: 'heart' });
    }
    G.effects.push({ type: kind, x: c * CELL, y: r * CELL, t: 22 });
    if (!G.exitOpen && G.needLeft() <= 0) {
      G.exitOpen = true;
      G.events.push({ type: 'exit' });
      G.banner = { text: 'ЛЮК ОТКРЫТ!', t: 150 };
      G.effects.push({ type: 'open', x: G.exitCell.c * CELL, y: G.exitCell.r * CELL, t: 34 });
    }
    return true;
  }

  function touchCell(p) {
    var c = cellX(p.x), r = cellY(p.y);
    var t = tileAt(c, r);
    if (REWARD_BY_TILE[t]) { collectAt(c, r, t); return; }
    if (t === T.EXIT && G.exitOpen) winLevel();
  }

  function pickCell(p) {
    var c = cellX(p.x), r = cellY(p.y);
    var t = tileAt(c, r);
    if (REWARD_BY_TILE[t]) collectAt(c, r, t);
    if (tileAt(c, r) === T.EXIT && G.exitOpen) { winLevel(); return; }
    if (p.state === 'idle' && holeAt(c, r) && supportedAt(p.x, p.y)) {
      p.state = 'pit'; p.pitT = PIT_FRAMES;
    }
  }

  function escapePit(p) {
    var c = cellX(p.x), r = cellY(p.y);
    if (r - 1 >= 0 && !isSolid(c, r - 1)) {
      p.y = (r - 1) * CELL;
      p.state = 'idle';
      p.pitT = 0;
      G.events.push({ type: 'hop' });
    } else {
      p.pitT = 12;
    }
  }

  function winLevel() {
    var p = G.player;
    if (p.state === 'win') return;
    p.state = 'win';
    G.state = 'clear';
    G.events.push({ type: 'win' });
  }

  function killPlayer(reason) {
    var p = G.player;
    if (p.state === 'dead') return;
    p.state = 'dead';
    G.state = 'dead';
    G.levelDeaths++;
    G.deathT = 100;
    G.shake = 14;
    G.effects.push({ type: 'death', x: p.x, y: p.y, t: 30 });
    G.events.push({ type: 'death' });
  }

  function killEnemy(e) {
    if (e.state === 'dead') return;
    e.state = 'dead';
    e.deadT = 26;
    G.effects.push({ type: 'poof', x: e.x, y: e.y, t: 24 });
    G.events.push({ type: 'kill' });
  }

  // ---------- копание и ямы ----------
  function tryDig(p, dir) {
    if (p.state !== 'idle') return;
    var c = cellX(p.x), r = cellY(p.y);
    var here = tileAt(c, r);
    if (here === T.LADDER || here === T.ROPE) return;
    if (!isSolid(c, r + 1)) return;
    var tc = c + dir, tr = r + 1;
    if (tileAt(tc, tr) !== T.BRICK) return;
    var tAbove = tileAt(tc, r);
    if (tAbove !== T.EMPTY && tAbove !== T.GOLD && tAbove !== T.GEM) return;
    if (holeAt(tc, tr)) return;
    p.state = 'dig'; p.dir = dir; p.digT = DIG_FRAMES; p.digC = tc; p.digR = tr;
    G.effects.push({ type: 'dig', x: tc * CELL, y: tr * CELL, t: DIG_FRAMES });
    G.events.push({ type: 'dig' });
  }

  function finishDig(p) {
    var key = p.digR * COLS + p.digC;
    G.grid[key] = T.EMPTY;
    G.holes.set(key, { t: HOLE_LIFE + (G.runOpts && G.runOpts.fuse ? 120 : 0) });
    p.state = 'idle';
    G.effects.push({ type: 'dust', x: p.digC * CELL, y: p.digR * CELL, t: 22 });
    G.events.push({ type: 'hole' });
  }

  function updateHoles() {
    var done = [];
    G.holes.forEach(function (hole, key) {
      hole.t--;
      if (hole.t <= 0) done.push(key);
    });
    for (var i = 0; i < done.length; i++) {
      var key2 = done[i];
      var c = key2 % COLS, r = Math.floor(key2 / COLS);
      G.holes.delete(key2);
      closeHole(c, r);
    }
  }

  function closeHole(c, r) {
    var key = r * COLS + c;
    var killed = 0;
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (e.state === 'dead') continue;
      if (cellX(e.x) === c && cellY(e.y) === r) { killEnemy(e); killed++; }
    }
    var p = G.player;
    if (p.state !== 'dead' && cellX(p.x) === c && cellY(p.y) === r) {
      if (G.inv.boots) {
        p.y = Math.max(0, (r - 1) * CELL);
        p.state = 'idle';
        G.effects.push({ type: 'flash', x: c * CELL, y: r * CELL, t: 14 });
        G.events.push({ type: 'hop' });
      } else {
        killPlayer('hole');
      }
    }
    if (killed) G.shake = 8;
    G.grid[key] = T.BRICK;
  }

  // ---------- оружие ----------
  // Кирка бьёт по пиксельной дистанции: враг впереди до 1.3 клетки, ±0.7 клетки по вертикали.
  function pickHit(p) {
    var dir = p.dir, best = null, bestDx = 1e9;
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (e.state === 'dead' || e.state === 'trapped' || e.state === 'stunned' || e.state === 'knock') continue;
      var dx = (e.x - p.x) * dir;
      var dy = e.y - p.y;
      if (dx < -PICK_BACK || dx > PICK_REACH) continue;
      if (Math.abs(dy) > PICK_VERT) continue;
      if (dx < bestDx) { bestDx = dx; best = e; }
    }
    return best;
  }

  function knockEnemy(e, dir) {
    var c = cellX(e.x), r = cellY(e.y);
    var tc = c + dir;
    e.dir = -dir;
    e.path = null;
    if (inBounds(tc, r) && !isSolid(tc, r)) {
      e.state = 'knock'; e.tc = tc; e.tr = r;
    } else {
      e.state = 'stunned'; e.stunT = STUN_FRAMES;
    }
  }

  function useWeapon(p, kind) {
    if (kind === 'pick') {
      if (!G.inv.pickaxe || p.cd > 0) return;
      p.cd = PICK_COOLDOWN;
      p.swing = 16;
      G.effects.push({ type: 'swing', x: p.x, y: p.y, dir: p.dir, t: 16 });
      var e = pickHit(p);
      if (e) {
        knockEnemy(e, p.dir);
        p.invuln = Math.max(p.invuln, 30);
        G.effects.push({ type: 'spark', x: e.x, y: e.y, dir: p.dir, t: 18 });
        G.shake = 4;
        G.events.push({ type: 'hit' });
      } else {
        G.events.push({ type: 'swing' });
      }
      return;
    }
    if (kind === 'dyn') {
      if (G.inv.dynamite <= 0 || p.cd > 0) return;
      G.inv.dynamite--;
      p.cd = 40;
      var cx = cellX(p.x), cy = cellY(p.y);
      for (var k = 0; k < G.enemies.length; k++) {
        var en = G.enemies[k];
        if (en.state === 'dead') continue;
        if (Math.abs(cellX(en.x) - cx) <= 2 && Math.abs(cellY(en.y) - cy) <= 2) killEnemy(en);
      }
      G.effects.push({ type: 'boom', x: cx * CELL, y: cy * CELL, t: 28 });
      G.shake = 20;
      G.events.push({ type: 'boom' });
      return;
    }
    if (kind === 'laser') {
      if (G.inv.laser <= 0 || p.cd > 0) return;
      G.inv.laser--;
      p.cd = 40;
      var lx = cellX(p.x), ly = cellY(p.y);
      var endX = lx;
      for (var s = 1; s <= 5; s++) {
        var sx = lx + p.dir * s;
        if (isSolid(sx, ly)) break;
        endX = sx;
        var killed = false;
        for (var m = 0; m < G.enemies.length; m++) {
          var em = G.enemies[m];
          if (em.state === 'dead') continue;
          if (cellX(em.x) === sx && cellY(em.y) === ly) { killEnemy(em); killed = true; }
        }
        if (killed) break;
      }
      G.effects.push({ type: 'laser', x: lx * CELL, y: ly * CELL, dir: p.dir, len: Math.abs(endX - lx) + 1, t: 16 });
      G.shake = 5;
      G.events.push({ type: 'laser' });
    }
  }

  // ---------- враги ----------
  function pathGrid() {
    var g = new Uint8Array(G.grid);
    if (!G.exitOpen) g[G.exitCell.r * COLS + G.exitCell.c] = T.BRICK;
    return g;
  }

  // Дейкстра по (клетка, в воздухе) до клетки игрока; возвращает список шагов.
  function planPath(e) {
    var g = pathGrid();
    var sc = cellX(e.x), sr = cellY(e.y);
    var p = G.player;
    var tc = cellX(p.x), tr = cellY(p.y);
    var N = COLS * ROWS * 2;
    var dist = new Float32Array(N);
    var prev = new Int32Array(N);
    var done = new Uint8Array(N);
    for (var q = 0; q < N; q++) { dist[q] = 1e9; prev[q] = -1; }
    var start = (sr * COLS + sc) * 2;
    dist[start] = 0;
    var heap = [start];
    while (heap.length) {
      var bi = 0;
      for (var i = 1; i < heap.length; i++) if (dist[heap[i]] < dist[heap[bi]]) bi = i;
      var cur = heap.splice(bi, 1)[0];
      if (done[cur]) continue;
      done[cur] = 1;
      var cellIdx = cur >> 1;
      var cc = cellIdx % COLS, cr = Math.floor(cellIdx / COLS);
      if (cc === tc && cr === tr) break;
      var nb = LR.neighbors(g, cc, cr, !!(cur & 1));
      for (var k = 0; k < nb.length; k++) {
        var n = nb[k];
        var ni = (n.r * COLS + n.c) * 2 + (n.air ? 1 : 0);
        var nd = dist[cur] + n.cost;
        if (nd < dist[ni]) { dist[ni] = nd; prev[ni] = cur; heap.push(ni); }
      }
    }
    var gi = (tr * COLS + tc) * 2;
    var goal = -1, gd = 1e9;
    if (dist[gi] < gd) { gd = dist[gi]; goal = gi; }
    if (dist[gi + 1] < gd) { gd = dist[gi + 1]; goal = gi + 1; }
    if (goal < 0 || gd >= 1e9) return null;
    var path = [];
    var c2 = goal;
    while (c2 !== -1 && c2 !== start) {
      var ci = c2 >> 1;
      path.push({ c: ci % COLS, r: Math.floor(ci / COLS), air: !!(c2 & 1) });
      c2 = prev[c2];
    }
    path.reverse();
    return path;
  }

  function enemyLandCheck(e) {
    if (e.state !== 'idle') return;
    if (!supportedAt(e.x, e.y)) { e.state = 'fall'; e.vy = 0; return; }
    var c = cellX(e.x), r = cellY(e.y);
    if (holeAt(c, r)) e.state = 'trapped';
  }

  function updateEnemies() {
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (e.state === 'dead') { if (e.deadT > 0) e.deadT--; continue; }
      if (e.wake > 0) { e.wake--; continue; }
      if (e.state === 'stunned') { if (--e.stunT <= 0) e.state = 'idle'; continue; }
      if (e.state === 'trapped') continue;
      e.anim++;

      if (e.state === 'knock') {
        var kx = e.tc * CELL;
        var kd = kx > e.x ? 1 : (kx < e.x ? -1 : 0);
        if (kd === 0) { e.state = 'stunned'; e.stunT = STUN_FRAMES; continue; }
        var knx = e.x + kd * KNOCK_SPEED;
        if ((kd > 0 && knx >= kx) || (kd < 0 && knx <= kx)) {
          e.x = kx; e.y = e.tr * CELL; e.state = 'stunned'; e.stunT = STUN_FRAMES;
        } else e.x = knx;
        continue;
      }

      if (e.state === 'fall') { stepFall(e, false); enemyLandCheck(e); continue; }

      if (e.state === 'climb') {
        var ty = e.tr * CELL;
        var d = ty > e.y ? 1 : (ty < e.y ? -1 : 0);
        if (d === 0) { e.state = 'idle'; enemyLandCheck(e); continue; }
        var ny = e.y + d * ENEMY_CLIMB * (G.speedMul || 1);
        if ((d > 0 && ny >= ty) || (d < 0 && ny <= ty)) { e.y = ty; e.state = 'idle'; enemyLandCheck(e); }
        else e.y = ny;
        continue;
      }

      if (e.state === 'walk') {
        var tx = e.tc * CELL;
        var dx = tx > e.x ? 1 : (tx < e.x ? -1 : 0);
        if (dx === 0) { e.state = 'idle'; enemyLandCheck(e); continue; }
        var nx = e.x + dx * ENEMY_SPEED * (G.speedMul || 1);
        if ((dx > 0 && nx >= tx) || (dx < 0 && nx <= tx)) { e.x = tx; e.state = 'idle'; enemyLandCheck(e); }
        else e.x = nx;
        continue;
      }

      // idle — планируем шаг
      e.pathT--;
      if (!e.path || !e.path.length || e.pathT <= 0) { e.path = planPath(e); e.pathT = 20; }
      if (!e.path || !e.path.length) continue;
      var step = e.path[0];
      var c = cellX(e.x), r = cellY(e.y);

      if (step.r === r && (step.c === c - 1 || step.c === c + 1)) {
        e.path.shift();
        e.tc = step.c; e.dir = step.c > c ? 1 : -1; e.state = 'walk';
      } else if (step.c === c && step.r === r - 1) {
        e.path.shift();
        e.x = c * CELL; e.tr = step.r; e.state = 'climb';
      } else if (step.c === c && step.r === r + 1) {
        e.path.shift();
        if (tileAt(c, r + 1) === T.LADDER) { e.x = c * CELL; e.tr = step.r; e.state = 'climb'; }
        else { e.state = 'fall'; e.vy = 0; }
      } else {
        e.path = null;
      }
    }
  }

  // ---------- столкновения ----------
  function checkContacts() {
    var p = G.player;
    if (p.state === 'dead' || p.state === 'win') return;
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (e.state === 'dead' || e.state === 'trapped' || e.state === 'stunned' || e.state === 'knock') continue;
      if (Math.abs(e.x - p.x) < 11 && Math.abs(e.y - p.y) < 13) {
        if (p.invuln > 0) continue;
        if (G.inv.helmet > 0) {
          G.inv.helmet--;
          e.state = 'stunned'; e.stunT = STUN_FRAMES;
          p.invuln = 100;
          G.effects.push({ type: 'flash', x: p.x, y: p.y, t: 16 });
          G.events.push({ type: 'clank' });
        } else {
          killPlayer('enemy');
        }
        break;
      }
    }
  }

  root.LRGame = G;
  G._priv = {};
})(window);
