// js/main.js — экраны, ввод, отрисовка, звук.
(function () {
  'use strict';

  var G = LRGame;
  var T = LR.T, CELL = LR.CELL, COLS = LR.COLS, ROWS = LR.ROWS;
  var canvas = document.getElementById('screen');
  var ctx = canvas.getContext('2d');

  // Нативное разрешение: art-пиксель = 2 CSS px, на retina ещё ×2.
  // Раньше холст был 384×360 и растягивался на 768×720 — отсюда и мыло.
  var DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  var Q = 2 * DPR;
  LRArt.setScale(Q);

  var tiles = LRArt.makeTiles();
  var spr = LRArt.makeSprites();
  var S = LRArt.S, K = LRArt.K, W = LRArt.W, H = LRArt.H;
  var overlay = document.getElementById('overlay');

  canvas.width = Math.round(W * Q);
  canvas.height = Math.round(H * Q);

  var SAVE = LRSave;
  SAVE.load();
  var ARENAS = window.ARENAS || [];
  var IS_TOUCH = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;
  var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (IS_TOUCH) document.documentElement.classList.add('touch-mode');   // CSS: прячет подсказки клавиш (.kb)
  var phase = 'title';       // title | map | shop | notes | awards | howto | daily | hotseat | intro | play | dead | clear | gameover | win
  var introT = 0;
  var shopTab = 0;           // 0 — «Навсегда», 1 — «В поход»
  var shopIdx = 0;
  var shopMsg = '';
  var shopFrom = 'title';    // откуда открыт магазин: title | clear
  var mapSel = 0;
  var paused = false;
  var soundOn = SAVE.data.sound !== false;
  var lastTime = 0, acc = 0;
  var STEP = 1000 / 60;
  var bgCache = null, bgLevel = -1;
  var prevPX = 0, prevPY = 0;

  // сюжет и режимы
  var dailyMode = null;      // модификатор «Смены дня» или null
  var hotseat = null;        // { level, turn, t1 } — локальная гонка на двоих
  var net = null;            // { code, arena, playing, time } — онлайн-дуэль на время
  var runFlags = { dig: false, kill: false };
  var ghostRec = null;       // запись текущего забега: [длительность, клетка, ...]
  var ghostPlan = null;      // призрак лучшего забега этого уровня
  var achNew = [];           // новые достижения за шаг (для показа)
  var lastStars = [0, 0, 0];
  var newBest = false;
  var newNote = false;
  var toastT = 0, toastText = '';

  // постоянные апгрейды («Навсегда»)
  var UPGRADES = [
    { id: 'pickaxe', name: 'Кирка мастера', price: 90, desc: 'кирка на старте каждого забега' },
    { id: 'boots', name: 'Сапоги старателя', price: 80, desc: 'своя яма больше не убивает' },
    { id: 'lives1', name: 'Вторая каска', price: 100, desc: '+1 жизнь на старте (3 → 4)' },
    { id: 'lives2', name: 'Третья каска', price: 150, desc: '+1 жизнь на старте (4 → 5)', req: 'lives1' },
    { id: 'pocket', name: 'Карман для динамита', price: 70, desc: 'динамит на старте: 1 шт.' },
    { id: 'fuse', name: 'Долгий запал', price: 60, desc: 'яма держится на 2 секунды дольше' },
    { id: 'lamp', name: 'Шахтёрский фонарь', price: 50, desc: 'свет вокруг героя шире' }
  ];
  // расходники («В поход»)
  var SHOP_USE = [
    { id: 'helmet', name: 'Каска', price: 18, desc: 'одно касание врага — каска ломается, враг замирает' },
    { id: 'dynamite', name: 'Динамит', price: 30, desc: 'D — взрыв 5×5, враги в зоне гибнут' },
    { id: 'laser', name: 'Луч', price: 50, desc: 'L — луч на 5 клеток вперёд' },
    { id: 'charm', name: 'Амулет', price: 45, desc: '+1 жизнь сразу' }
  ];
  var MOD_LABEL = {
    fast: 'Быстрая смена', blind: 'Темнота', work: 'Голыми руками',
    gold: 'Золотая смена', normal: 'Обычная смена'
  };
  var MOD_DESC = {
    fast: 'кобольды на 30% быстрее',
    blind: 'только 2 жизни',
    work: 'без снаряжения: ни кирки, ни сапог, ни динамита',
    gold: 'монеты за смену удваиваются',
    normal: 'без модификатора'
  };
  var ACH = [
    { id: 'first_shift', name: 'Первая смена', desc: 'пройти 1-й уровень', coins: 10 },
    { id: 'all_gold_1', name: 'Ровная рука', desc: 'пройти уровень, собрав всё и без смертей', coins: 15 },
    { id: 'speed_1', name: 'Скороход', desc: 'получить три звезды за уровень', coins: 20 },
    { id: 'no_dig_1', name: 'Без кирки', desc: 'пройти уровень, не выкопав ни одной ямы', coins: 15 },
    { id: 'pit_master', name: 'Кобольд в яме', desc: 'победить кобольда', coins: 10 },
    { id: 'notes_5', name: 'Пять записок', desc: 'найти 5 записок Искры', coins: 25 },
    { id: 'notes_10', name: 'Хранитель шахты', desc: 'найти все 10 записок', coins: 50 },
    { id: 'stars_15', name: 'Половина звёзд', desc: 'собрать 15 звёзд', coins: 30 },
    { id: 'stars_30', name: 'Все звёзды', desc: 'собрать 30 звёзд', coins: 100 },
    { id: 'chest_5', name: 'Сундучный барон', desc: 'открыть 5 сундуков', coins: 20 },
    { id: 'heart_save', name: 'Второй шанс', desc: 'пройти уровень с 1 жизнью, не умерев', coins: 20 },
    { id: 'daily_3', name: 'Три дня подряд', desc: 'серия смен 3 дня', coins: 30 },
    { id: 'daily_7', name: 'Неделя в шахте', desc: 'серия смен 7 дней', coins: 70 },
    { id: 'shop_first', name: 'Первая покупка', desc: 'что-нибудь купить в Арсенале', coins: 5 },
    { id: 'final_clear', name: 'Жила открыта', desc: 'пройти все 10 глав', coins: 100 }
  ];
  var ROSA = [
    'Кирка — двадцать пять монет. Дорого? Сходи ещё раз — золото не убежит.',
    'Каска ломается один раз. Второй раз ломается голова.',
    'Динамит — тридцать. Только не под собой, милок.',
    'Луч — пятьдесят. Бьёт далеко, а монеты собирает вблизи.',
    'Сапоги — двадцать восемь. Своя яма своих не ест.',
    'Амулет — сорок пять. Одна лишняя жизнь дороже копилки.'
  ];

  // ---------- ввод ----------
  var KEYS = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    KeyZ: 'digL', KeyX: 'digR', Space: 'use', KeyD: 'dyn', KeyL: 'laser',
    KeyP: 'pause', KeyM: 'mute', KeyR: 'restart', KeyN: 'next', Enter: 'ok', Escape: 'esc'
  };
  var held = {}, edge = {};

  window.addEventListener('keydown', function (ev) {
    // в поле ввода (код комнаты и т.п.) буквы не перехватываем: только Esc и Enter
    var tg = ev.target;
    if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA') &&
        ev.code !== 'Escape' && ev.code !== 'Enter') return;
    var k = KEYS[ev.code];
    if (!k) return;
    ev.preventDefault();
    if (!held[k]) edge[k] = true;
    held[k] = true;
    onKey(k);
  });
  window.addEventListener('keyup', function (ev) {
    var k = KEYS[ev.code];
    if (k) { held[k] = false; ev.preventDefault(); }
  });

  overlay.addEventListener('click', function (ev) {
    var el = ev.target.closest
      ? ev.target.closest('[data-action],[data-level],[data-upg],[data-use],[data-tab]') : null;
    if (!el) return;
    var lv = el.getAttribute('data-level');
    var upg = el.getAttribute('data-upg');
    var use = el.getAttribute('data-use');
    var tb = el.getAttribute('data-tab');
    if (lv !== null) { pickLevel(parseInt(lv, 10)); return; }
    if (upg !== null) { buyUpgrade(upg); return; }
    if (use !== null) { tryBuy(use); return; }
    if (tb !== null) { shopTab = parseInt(tb, 10); shopIdx = 0; shopMsg = ''; renderShop(); return; }
    var a = el.getAttribute('data-action');
    if (a === 'play') startRun({ start: SAVE.data.lastLevel || 0 });
    else if (a === 'map') showMap();
    else if (a === 'notes') showNotes();
    else if (a === 'awards') showAwards();
    else if (a === 'howto') showHow();
    else if (a === 'daily') showDaily();
    else if (a === 'shop') openShop('title');
    else if (a === 'clear-shop') openShop('clear');
    else if (a === 'back') goBack();
    else if (a === 'next') leaveShop();
    else if (a === 'title') goTitle();
    else if (a === 'resume') showPause(false);
    else if (a === 'restart') restartLevel();
    else if (a === 'pause-title') { showPause(false); goTitle(); }
    else if (a === 'daily-start') startDaily();
    else if (a === 'hotseat') showHotseat();
    else if (a === 'hotseat-next') hotseatNext();
    else if (a === 'hotseat-again') startHotseat(hotseat.level);
    else if (a === 'net') showNet();
    else if (a === 'net-create') netCreate();
    else if (a === 'net-join') netJoinFromInput();
    else if (a === 'net-play') netPlay();
    else if (a === 'reset') tryReset();
  });

  function snapshotInput() {
    return {
      left: !!held.left, right: !!held.right, up: !!held.up, down: !!held.down,
      digL: !!edge.digL, digR: !!edge.digR, use: !!edge.use, dyn: !!edge.dyn, laser: !!edge.laser
    };
  }

  // ---------- звук ----------
  var actx = null;
  function audio() {
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
    }
    return actx;
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!soundOn) return;
    var a = audio();
    if (!a) return;
    var t0 = a.currentTime + (delay || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.linearRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol || 0.05, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function consumeEvents() {
    if (!G.events.length) return;
    for (var i = 0; i < G.events.length; i++) {
      var t = G.events[i].type;
      if (t === 'dig' || t === 'hole') runFlags.dig = true;
      if (t === 'kill') runFlags.kill = true;
      if (t === 'gold') tone(880, 0.08, 'square', 0.045, 1320);
      else if (t === 'gem') { tone(1175, 0.1, 'triangle', 0.06, 1760); tone(1760, 0.12, 'triangle', 0.04, 2340, 0.07); }
      else if (t === 'key') { tone(660, 0.09, 'square', 0.05, 990); tone(990, 0.1, 'square', 0.045, 1320, 0.09); }
      else if (t === 'chest') { tone(330, 0.1, 'triangle', 0.06, 520); tone(660, 0.12, 'square', 0.05, 880, 0.1); }
      else if (t === 'heart') { tone(740, 0.12, 'sine', 0.06, 1110); }
      else if (t === 'dig') tone(140, 0.06, 'square', 0.045);
      else if (t === 'hole') tone(90, 0.1, 'sawtooth', 0.05, 60);
      else if (t === 'death') tone(300, 0.5, 'sawtooth', 0.07, 60);
      else if (t === 'win') { tone(523, 0.1, 'square', 0.05); tone(659, 0.1, 'square', 0.05, 0, 0.11); tone(784, 0.22, 'square', 0.05, 0, 0.23); }
      else if (t === 'exit') { tone(660, 0.16, 'triangle', 0.06, 990); tone(990, 0.2, 'triangle', 0.05, 1320, 0.14); }
      else if (t === 'hop') tone(420, 0.06, 'triangle', 0.04, 620);
      else if (t === 'kill') tone(180, 0.18, 'square', 0.06, 70);
      else if (t === 'hit') { tone(300, 0.07, 'square', 0.06, 110); tone(1200, 0.06, 'triangle', 0.035, 700, 0.02); }
      else if (t === 'swing') tone(260, 0.07, 'square', 0.04, 150);
      else if (t === 'clank') tone(1200, 0.1, 'square', 0.05, 500);
      else if (t === 'boom') { tone(70, 0.35, 'sawtooth', 0.08, 30); tone(180, 0.2, 'square', 0.05, 40, 0.02); }
      else if (t === 'laser') tone(1500, 0.14, 'sawtooth', 0.05, 400);
      else if (t === 'buy') tone(700, 0.08, 'triangle', 0.05, 1100);
    }
    G.events.length = 0;
  }

  // ---------- фазы ----------
  function hideOverlay() {
    overlay.classList.add('hidden');
    overlay.innerHTML = '';
  }
  function toast(text) { toastT = 170; toastText = text; }
  // подсказка клавиши в кнопке; на сенсорных экранах прячется (CSS: .kb)
  function kb(k) { return ' <span class="kb">(' + k + ')</span>'; }

  // опции забега: постоянные апгрейды из сохранения + то, что просит режим
  function runOptsFor(extra) {
    var up = SAVE.data.upgrades || {};
    var o = {
      upgrades: { pickaxe: !!up.pickaxe, boots: !!up.boots, lives1: !!up.lives1, lives2: !!up.lives2, pocket: !!up.pocket },
      fuse: !!up.fuse, lamp: !!up.lamp
    };
    if (extra) for (var k in extra) if (extra.hasOwnProperty(k)) o[k] = extra[k];
    return o;
  }

  // призрак: запись нового забега с чистого листа, показ — из сохранения
  function beginGhost(idx) {
    ghostRec = [];
    ghostPlan = (SAVE.data.ghosts && SAVE.data.ghosts[idx]) ? SAVE.data.ghosts[idx] : null;
  }
  // сброс состояния забега: пауза, флаги ачивок, новые награды, запись призрака
  function resetRunState() {
    paused = false;
    runFlags.dig = false; runFlags.kill = false;
    achNew = [];
    ghostRec = [];
  }

  // обычный забег с выбранной главы
  function startRun(extra) {
    var o = runOptsFor(extra);
    dailyMode = (extra && extra.daily) || null;
    hotseat = null;
    resetRunState();
    G.startRun(o);
    G.coins = SAVE.data.coins;
    beginGhost(o.start || 0);
    hideOverlay();
    phase = 'intro'; introT = 110;
    prevPX = G.player.x; prevPY = G.player.y;
    updateHud();
  }

  function restartLevel() {
    if (hotseat) { startHotseat(hotseat.level); return; }
    resetRunState();
    G.loadLevel(G.levelIndex);
    beginGhost(G.levelIndex);
    hideOverlay();
    phase = 'intro'; introT = 60;
    prevPX = G.player.x; prevPY = G.player.y;
    updateHud();
  }
  function fmtTime(frames) {
    return (Math.round(frames / 60 * 10) / 10).toString().replace('.', ',') + ' с';
  }
  function starsStr(arr) {
    return (arr[0] ? '★' : '☆') + (arr[1] ? '★' : '☆') + (arr[2] ? '★' : '☆');
  }
  function statusLine() {
    var parts = ['★ ' + SAVE.totalStars() + '/30'];
    var st = SAVE.streakShown();
    if (st > 0) parts.push('серия ' + st);
    parts.push('записки ' + SAVE.data.notes.length + '/10');
    return parts.join(' · ');
  }
  function dailyInfo() {
    var n = SAVE.dayNumber();
    var mods = ['fast', 'blind', 'work', 'gold', 'normal'];
    return { idx: n % LEVELS.length, mod: mods[n % mods.length] };
  }

  function showTitle() {
    phase = 'title';
    var d = SAVE.data;
    var hasSave = SAVE.totalStars() > 0 || d.coins > 0;
    var lvIdx = Math.max(0, Math.min(d.lastLevel || 0, LEVELS.length - 1));
    var lv = LEVELS[lvIdx];
    var primary = hasSave
      ? 'Продолжить: глава ' + (lvIdx + 1) + ' — ' + lv.chapter
      : 'Играть';
    var dailyBadge = SAVE.dailyDone() ? 'пройдена ✓' : 'сегодня не играл';
    overlay.innerHTML =
      '<div class="panel title">' +
      '<h1>LODE RUNNER<span>ARMORY</span></h1>' +
      '<p class="sub">Десять печатей шахты Арсенал</p>' +
      (hasSave ? '<p class="stats">' + statusLine() + '</p>' : '') +
      '<button class="big" data-action="play">' + primary + '&nbsp;' + kb('Enter') + '</button>' +
      '<div class="menu">' +
      '<button data-action="shop">Арсенал · ' + d.coins + '</button>' +
      '<button data-action="map">Карта шахты</button>' +
      '<button data-action="daily">Смена дня<span>' + dailyBadge + '</span></button>' +
      '<button data-action="notes">Записки ' + d.notes.length + '/10</button>' +
      '<button data-action="awards">Награды ' + d.ach.length + '/' + ACH.length + '</button>' +
      '<button data-action="hotseat">Гонка на двоих</button>' +
      '<button data-action="net">Дуэль по сети</button>' +
      '<button data-action="howto">Как играть</button>' +
      '</div>' +
      '<p class="tiny">Смена первая. Собери металл — открой люк — спустись ниже.<br>' +
      'звук: ' + (soundOn ? 'вкл' : 'выкл') + ' (M) · прогресс сохраняется сам</p>' +
      '</div>';
    overlay.classList.remove('hidden');
    updateHud();
  }
  // выдать достижение (один раз) и наградить монетами
  function checkAch(id) {
    if (SAVE.hasAch(id)) return;
    for (var i = 0; i < ACH.length; i++) {
      if (ACH[i].id === id) {
        SAVE.giveAch(id);
        achNew.push(ACH[i]);
        G.coins += ACH[i].coins;
        SAVE.data.coins = G.coins;
        SAVE.flush();
        return;
      }
    }
  }

  // результаты уровня в сохранение: звёзды, рекорд, записка, призрак, монеты
  function recordClear() {
    var sum = G.lastSummary;
    var idx = G.levelIndex;
    var lv = LEVELS[idx];
    var s3 = sum.time <= (lv.par || 999) * 60;
    var s2 = sum.allGot && sum.deaths === 0;
    var stars = [1, s2 ? 1 : 0, s3 ? 1 : 0];
    lastStars = stars;
    newNote = false;
    newBest = false;
    if (dailyMode) {
      lastStars = null;
      return { stars: null, streak: SAVE.dailyComplete().streak };
    }
    var res = SAVE.recordLevel(idx, stars, sum.time);
    newBest = res.newBest;
    if (SAVE.addNote(idx)) newNote = true;
    SAVE.data.chests = (SAVE.data.chests || 0) + sum.chest;
    if (res.newBest && ghostRec && ghostRec.length) {
      SAVE.data.ghosts = SAVE.data.ghosts || {};
      SAVE.data.ghosts[idx] = ghostRec;
    }
    SAVE.data.coins = G.coins;
    SAVE.flush();
    return res;
  }

  function achAfterLevel(sum, stars) {
    if (G.levelIndex === 0) checkAch('first_shift');
    if (sum.allGot && sum.deaths === 0) checkAch('all_gold_1');
    if (stars && stars[0] && stars[1] && stars[2]) checkAch('speed_1');
    if (!runFlags.dig) checkAch('no_dig_1');
    if (runFlags.kill) checkAch('pit_master');
    var nn = SAVE.data.notes.length;
    if (nn >= 5) checkAch('notes_5');
    if (nn >= 10) checkAch('notes_10');
    var ts = SAVE.totalStars();
    if (ts >= 15) checkAch('stars_15');
    if (ts >= 30) checkAch('stars_30');
    if ((SAVE.data.chests || 0) >= 5) checkAch('chest_5');
    if (G.lives === 1 && sum.deaths === 0) checkAch('heart_save');
    if (G.levelIndex === LEVELS.length - 1) checkAch('final_clear');
  }

  function showClear() {
    phase = 'clear';
    var sum = G.lastSummary || G.finishLevel();
    if (hotseat) { showHotseatResult(sum); return; }
    if (net && net.playing) { showNetResult(sum); return; }
    var rec = recordClear();
    achAfterLevel(sum, rec.stars);
    var lv = (G.pool || LEVELS)[G.levelIndex];
    var parts = [];
    parts.push('золото ' + sum.gold + '/' + sum.goldTotal);
    if (sum.gem) parts.push('самоцветы ' + sum.gem);
    if (sum.key) parts.push('ключ');
    if (sum.chest) parts.push('сундук');
    if (sum.heart) parts.push('сердце');
    var html = '<div class="panel">';
    if (dailyMode) {
      var bonus = 30 + (rec.streak >= 3 ? 10 : 0) + (rec.streak >= 7 ? 20 : 0);
      G.coins += bonus; SAVE.data.coins = G.coins; SAVE.flush();
      if (rec.streak >= 3) checkAch('daily_3');
      if (rec.streak >= 7) checkAch('daily_7');
      html += '<h2 class="good">Смена дня сдана!</h2>' +
        '<p class="big">' + lv.chapter + ' — ' + lv.name + '</p>' +
        '<p>модификатор: <b>' + MOD_LABEL[dailyMode] + '</b> (' + MOD_DESC[dailyMode] + ')</p>' +
        '<p>за уровень: <b>+' + sum.coins + ' монет</b>' + (dailyMode === 'gold' ? ' — золотая смена, ×2' : '') + '</p>' +
        '<p>время: <b>' + fmtTime(sum.time) + '</b></p>' +
        '<p>+ ' + bonus + ' монет · серия: <b>' + rec.streak + '</b></p>' +
        '<p class="tiny">Завтра — новая смена. Не разорви серию!</p>' +
        '<button data-action="title">В меню&nbsp;' + kb('Enter') + '</button></div>';
    } else {
      html += '<h2>Уровень пройден!</h2>' +
        '<p class="stars-row">' + starsStr(lastStars) + '</p>' +
        '<p class="big">' + parts.join(' · ') + '</p>' +
        '<p>время <b>' + fmtTime(sum.time) + '</b>' +
        (newBest ? ' — <b>новый рекорд!</b>' : '') +
        ' &nbsp;·&nbsp; пара ' + lv.par + ' с</p>' +
        '<p>+ ' + sum.coins + ' монет &nbsp; + ' + sum.points + ' очков &nbsp;·&nbsp; в кошельке: <b>' + sum.totalCoins + '</b></p>' +
        (newNote ? '<p class="note-new">Найдена записка Искры! (' + SAVE.data.notes.length + '/10)</p>' : '') +
        '<p class="after">' + (lv.after || '') + '</p>';
      if (achNew.length) {
        html += '<p class="ach-new">' + achNew.map(function (a) { return '★ ' + a.name + ' (+' + a.coins + ')'; }).join(' &nbsp; ') + '</p>';
      }
      html += '<button data-action="clear-shop">Дальше&nbsp;' + kb('Enter') + '</button></div>';
    }
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
    updateHud();
  }
  function showGameOver() {
    phase = 'gameover';
    SAVE.data.coins = G.coins;
    SAVE.data.lastLevel = G.levelIndex;
    SAVE.flush();
    overlay.innerHTML =
      '<div class="panel">' +
      '<h2 class="bad">Игра окончена</h2>' +
      '<p class="big">Очки: ' + G.score + '</p>' +
      '<p>Монет в кошельке: ' + G.coins + ' &nbsp;·&nbsp; глава ' + (G.levelIndex + 1) + ' — ' + LEVELS[G.levelIndex].chapter + '</p>' +
      '<button data-action="play">Ещё раз с главы ' + (G.levelIndex + 1) + '&nbsp;' + kb('Enter') + '</button>' +
      '<button data-action="title">В меню&nbsp;' + kb('Esc') + '</button>' +
      '</div>';
    overlay.classList.remove('hidden');
  }
  function showWin() {
    phase = 'win';
    overlay.innerHTML =
      '<div class="panel">' +
      '<h2 class="good">Жила открыта</h2>' +
      '<p class="story-line">В сокровищнице не золото: станки, кирки, каски, старый компас.</p>' +
      '<p class="story-line">Это и есть «Арсенал» — тот, что Булыга хотел продать вместе с артелью.</p>' +
      '<p class="story-line">Люк наверху открыт, и наверх поднимается вся артель.</p>' +
      '<p class="story-line">Булыга остаётся внизу. Кир вешает каску на гвоздь — и становится бригадиром.</p>' +
      '<p class="big">Очки: ' + G.score + ' &nbsp;·&nbsp; монет: ' + G.coins + ' &nbsp;·&nbsp; ★ ' + SAVE.totalStars() + '/30</p>' +
      '<button data-action="notes">Записки (' + SAVE.data.notes.length + '/10)</button>' +
      '<button data-action="title">В меню&nbsp;' + kb('Enter') + '</button>' +
      '</div>';
    overlay.classList.remove('hidden');
  }
  function showPause(on) {
    paused = on;
    if (on) {
      overlay.innerHTML =
        '<div class="panel">' +
        '<h2>Пауза</h2>' +
        '<p class="big">Глава ' + (G.levelIndex + 1) + ' — ' + LEVELS[G.levelIndex].chapter + '</p>' +
        '<div class="menu">' +
        '<button data-action="resume">Продолжить&nbsp;' + kb('P') + '</button>' +
        '<button data-action="restart">Заново&nbsp;' + kb('R') + '</button>' +
        '<button data-action="pause-title">В меню&nbsp;' + kb('Esc') + '</button>' +
        '</div></div>';
      overlay.classList.remove('hidden');
    } else hideOverlay();
  }
  function openShop(from) {
    shopFrom = from || 'title';
    if (shopFrom === 'title') { G.coins = SAVE.data.coins; }
    shopTab = 0; shopIdx = 0; shopMsg = '';
    renderShop();
    phase = 'shop';
    updateHud();
  }

  // ---------- магазин ----------
  function upgName(id) {
    for (var i = 0; i < UPGRADES.length; i++) if (UPGRADES[i].id === id) return UPGRADES[i].name;
    return id;
  }
  function renderShop() {
    var html = '<div class="panel shop">' +
      '<h2>Арсенал <small>у тёти Розы</small></h2>' +
      '<p class="coins">Монет: <b>' + G.coins + '</b>' +
      (shopFrom === 'clear' ? ' &nbsp;·&nbsp; жизней: <b>' + G.lives + '</b>' : '') + '</p>' +
      '<p class="rosa">«' + ROSA[SAVE.dayNumber() % ROSA.length] + '»</p>' +
      '<div class="tabs">' +
      '<button data-tab="0" class="' + (shopTab === 0 ? 'on' : '') + '">Навсегда</button>' +
      '<button data-tab="1" class="' + (shopTab === 1 ? 'on' : '') + '">В поход</button>' +
      '</div>';
    if (shopTab === 0) {
      html += '<ul class="items">';
      for (var i = 0; i < UPGRADES.length; i++) {
        var u = UPGRADES[i];
        var has = SAVE.hasUpg(u.id);
        var locked = u.req && !SAVE.hasUpg(u.req);
        var poor = G.coins < u.price;
        var cls = 'item' + (i === shopIdx ? ' sel' : '') + (has ? ' has' : '') + ((poor || locked) ? ' poor' : '');
        html += '<li class="' + cls + '" data-upg="' + u.id + '">' +
          '<span class="name">' + u.name + '</span>' +
          '<span class="price">' + (has ? 'куплено' : u.price + ' мон.') + '</span>' +
          '<span class="desc">' + u.desc + (locked ? ' · сначала «' + upgName(u.req) + '»' : '') + '</span></li>';
      }
      html += '</ul>';
    } else {
      html += '<ul class="items">';
      for (var j = 0; j < SHOP_USE.length; j++) {
        var it = SHOP_USE[j];
        var cnt = G.countItem(it.id);
        var got = G.hasItem(it.id);
        var poor2 = G.coins < it.price;
        var cls2 = 'item' + (j === shopIdx ? ' sel' : '') + (got && cnt === 0 && it.id !== 'charm' ? ' has' : '') + (poor2 ? ' poor' : '');
        html += '<li class="' + cls2 + '" data-use="' + it.id + '">' +
          '<span class="name">' + it.name + (cnt ? ' ×' + cnt : '') + '</span>' +
          '<span class="price">' + it.price + ' мон.</span>' +
          '<span class="desc">' + it.desc + '</span></li>';
      }
      html += '</ul>';
    }
    html += '<p class="msg">' + (shopMsg || (IS_TOUCH ? 'Нажми на предмет, чтобы купить или включить' : '↑↓ выбрать · Enter купить · ←→ вкладка · Esc назад')) + '</p>' +
      (shopFrom === 'clear'
        ? '<button data-action="next">На следующий уровень&nbsp;' + kb('N') + '</button>'
        : '<button data-action="back">Назад в меню&nbsp;' + kb('Esc') + '</button>') +
      '</div>';
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
  }
  function tryBuy(id) {
    if (dailyMode) { shopMsg = 'В смене дня снаряжение не продаётся'; renderShop(); return; }
    var res = G.buy(id);
    if (res.ok) {
      SAVE.data.coins = G.coins;
      SAVE.flush();
      checkAch('shop_first');
    }
    shopMsg = res.ok ? 'Куплено!' : ('Нельзя: ' + res.reason);
    renderShop();
    updateHud();
  }
  function buyUpgrade(id) {
    var u = null;
    for (var i = 0; i < UPGRADES.length; i++) if (UPGRADES[i].id === id) u = UPGRADES[i];
    if (!u) return;
    if (SAVE.hasUpg(id)) { shopMsg = 'Уже куплено'; renderShop(); return; }
    if (u.req && !SAVE.hasUpg(u.req)) { shopMsg = 'Сначала купи «' + upgName(u.req) + '»'; renderShop(); return; }
    if (G.coins < u.price) { shopMsg = 'Не хватает ' + (u.price - G.coins) + ' монет'; renderShop(); return; }
    G.coins -= u.price;
    SAVE.setUpg(id);
    SAVE.data.coins = G.coins;
    SAVE.flush();
    checkAch('shop_first');
    shopMsg = 'Куплено: ' + u.name + ' — действует с нового забега';
    renderShop();
    updateHud();
  }
  function leaveShop() {
    shopMsg = '';
    hideOverlay();
    if (dailyMode) { goTitle(); return; }
    var r = G.nextLevel();
    if (r === 'win') { showWin(); return; }
    phase = 'intro'; introT = 110;
    resetRunState();
    beginGhost(G.levelIndex);
    prevPX = G.player.x; prevPY = G.player.y;
    updateHud();
  }

  // ---------- общие переходы ----------
  function goTitle() { dailyMode = null; hotseat = null; net = null; phase = 'title'; showTitle(); }
  function goBack() {
    if (phase === 'shop') { if (shopFrom === 'clear') leaveShop(); else goTitle(); return; }
    goTitle();
  }
  function tryReset() {
    if (!window.confirm('Сбросить весь прогресс: звёзды, монеты, записки и награды?')) return;
    SAVE.reset();
    soundOn = true;
    SAVE.data.sound = true;
    SAVE.flush();
    G.coins = 0;
    goTitle();
    toast('Прогресс сброшен');
  }

  // ---------- карта шахты ----------
  function levelOpen(idx) {
    if (idx === 0) return true;
    return !!SAVE.starsOf(idx - 1)[0];
  }
  function showMap() {
    phase = 'map';
    var html = '<div class="panel map">' +
      '<h2>Ствол шахты</h2>' +
      '<ul class="levels">';
    for (var i = 0; i < LEVELS.length; i++) {
      var lv = LEVELS[i];
      var open = levelOpen(i);
      var st = SAVE.starsOf(i);
      var best = SAVE.bestOf(i);
      var cls = 'lvl' + (open ? '' : ' locked') + (i === mapSel ? ' sel' : '');
      html += '<li class="' + cls + '"' + (open ? ' data-level="' + i + '"' : '') + '>' +
        '<span class="num">' + (i + 1) + '</span>' +
        '<span class="nm">' + lv.chapter + ' <i>' + lv.name + '</i></span>' +
        '<span class="stars">' + (open ? starsStr(st) : '🔒') + '</span>' +
        '<span class="tm">' + (best ? fmtTime(best) : (open ? '—' : 'пройди главу ' + i)) + '</span>' +
        '</li>';
    }
    html += '</ul>' +
      '<p class="stars-total">★ ' + SAVE.totalStars() + ' / 30 &nbsp;·&nbsp; записки ' + SAVE.data.notes.length + '/10</p>' +
      '<button data-action="back">Назад&nbsp;' + kb('Esc') + '</button></div>';
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
    updateHud();
  }
  function pickLevel(idx) {
    if (phase === 'hotseat') {
      if (idx < LEVELS.length) startHotseat(idx, 1, 'lv');
      else startHotseat(idx - LEVELS.length, 1, 'ar');
      return;
    }
    if (!levelOpen(idx)) return;
    mapSel = idx;
    startRun({ start: idx });
  }

  // ---------- записки ----------
  function showNotes() {
    phase = 'notes';
    var html = '<div class="panel notes-panel"><h2>Записки Искры</h2><div class="notes">';
    for (var i = 0; i < LEVELS.length; i++) {
      var has = SAVE.hasNote(i);
      html += '<div class="note' + (has ? '' : ' closed') + '">' +
        '<b>' + (i + 1) + '. ' + LEVELS[i].chapter + '</b>' +
        '<span>' + (has ? LEVELS[i].note : 'пройди главу ' + (i + 1)) + '</span></div>';
    }
    html += '</div><p class="tiny">' + SAVE.data.notes.length + ' из 10</p>' +
      '<button data-action="back">Назад&nbsp;' + kb('Esc') + '</button></div>';
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
  }

  // ---------- награды ----------
  function showAwards() {
    phase = 'awards';
    var html = '<div class="panel awards-panel"><h2>Награды</h2><div class="awards">';
    for (var i = 0; i < ACH.length; i++) {
      var a = ACH[i];
      var got = SAVE.hasAch(a.id);
      html += '<div class="award' + (got ? ' got' : '') + '"><b>' + (got ? '★ ' : '') + a.name + '</b>' +
        '<span>' + a.desc + '</span><i>+' + a.coins + ' монет</i></div>';
    }
    html += '</div><p class="tiny">' + SAVE.data.ach.length + ' из ' + ACH.length + '</p>' +
      '<button data-action="back">Назад&nbsp;' + kb('Esc') + '</button></div>';
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
  }

  // ---------- как играть ----------
  function showHow() {
    phase = 'howto';
    overlay.innerHTML =
      '<div class="panel howto">' +
      '<h2>Как играть</h2>' +
      '<ul class="ctrl">' +
      '<li><b>← → ↑ ↓</b> ходить и лазать, <b>↓</b> на канате — спрыгнуть</li>' +
      '<li><b>Z / X</b> копать яму влево / вправо</li>' +
      '<li><b>Пробел</b> кирка · <b>D</b> динамит · <b>L</b> луч</li>' +
      '<li><b>P</b> пауза · <b>R</b> заново · <b>M</b> звук · <b>Esc</b> назад</li>' +
      (IS_TOUCH ? '<li><b>На телефоне</b> — кнопки под полем: стрелки, «копать ◀ ▶», «кирка», «динамит», «луч», «пауза»</li>' : '') +
      '</ul>' +
      '<p class="hint">Собери <b>всё золото</b>, <b>самоцветы</b> и <b>ключ</b> (если он есть) — откроется люк. ' +
      'Сундук даёт монеты сразу, сердце — лишнюю жизнь.</p>' +
      '<p class="hint"><b>Кобольд</b> (фиолетовый, с рогами) гонится за тобой. Выкопай яму — он провалится; ' +
      'пробеги над ямой наверх, пока она не затянулась, и беги дальше. В яме он сидит недолго, а яма потом закрывается.</p>' +
      '<p class="hint">Три звезды за главу: ★ пройдено · ★★ всё собрано и без смертей · ★★★ уложился в пару-время.</p>' +
      '<button data-action="reset">Сбросить прогресс</button>' +
      '<button data-action="back">Назад&nbsp;' + kb('Esc') + '</button></div>';
    overlay.classList.remove('hidden');
  }

  // ---------- смена дня ----------
  function showDaily() {
    phase = 'daily';
    var inf = dailyInfo();
    var lv = LEVELS[inf.idx];
    var done = SAVE.dailyDone();
    var st = SAVE.streakShown();
    var html = '<div class="panel"><h2>Смена дня</h2>' +
      '<p class="sub">' + SAVE.today() + ' · ' + MOD_LABEL[inf.mod] + '</p>' +
      '<p class="big">Глава ' + (inf.idx + 1) + ' — ' + lv.chapter + '</p>' +
      '<p class="hint">Модификатор: <b>' + MOD_DESC[inf.mod] + '</b>.</p>' +
      (st > 0 ? '<p>Серия: <b>' + st + '</b> дн. 🔥</p>' : '') +
      '<p class="hint">Награда: 30 монет · за серию 3 дня +10 · за серию 7 дней +20</p>' +
      (done
        ? '<p class="big">Сегодняшняя смена уже сдана ✓</p><button data-action="back">Назад&nbsp;' + kb('Esc') + '</button>'
        : '<button data-action="daily-start">Начать смену&nbsp;' + kb('Enter') + '</button><button data-action="back">Назад&nbsp;' + kb('Esc') + '</button>') +
      '</div>';
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
  }
  function startDaily() {
    var inf = dailyInfo();
    var extra = { start: inf.idx, daily: inf.mod };
    if (inf.mod === 'fast') extra.speedMul = 1.3;
    if (inf.mod === 'blind') extra.lives = 2;
    if (inf.mod === 'work') extra.noItems = true;
    if (inf.mod === 'gold') extra.coinMul = 2;
    startRun(extra);
  }

  // ---------- гонка на двоих (один компьютер, по очереди) ----------
  function poolFor(name) { return name === 'ar' ? ARENAS : LEVELS; }
  function showHotseat() {
    phase = 'hotseat';
    var html = '<div class="panel map"><h2>Гонка на двоих</h2>' +
      '<p class="hint">Один компьютер, по очереди: игрок 1 проходит выбранное на время, затем игрок 2 — то же самое. Кто быстрее — победил.</p>' +
      '<ul class="levels">';
    for (var i = 0; i < LEVELS.length; i++) {
      var lv = LEVELS[i];
      html += '<li class="lvl' + (i === mapSel ? ' sel' : '') + '" data-level="' + i + '">' +
        '<span class="num">' + (i + 1) + '</span>' +
        '<span class="nm">' + lv.chapter + ' <i>' + lv.name + '</i></span>' +
        '<span class="tm">пара ' + lv.par + ' с</span></li>';
    }
    if (ARENAS.length) {
      html += '<li class="lvl sep"><span class="nm">Арены — короткие, для гонки</span></li>';
      for (var j = 0; j < ARENAS.length; j++) {
        var av = ARENAS[j];
        var gi = LEVELS.length + j;
        html += '<li class="lvl' + (gi === mapSel ? ' sel' : '') + '" data-level="' + gi + '">' +
          '<span class="num">' + (j + 1) + '</span>' +
          '<span class="nm">' + av.name + '</span>' +
          '<span class="tm">пара ' + av.par + ' с</span></li>';
      }
    }
    html += '</ul><button data-action="back">Назад&nbsp;' + kb('Esc') + '</button></div>';
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
  }
  function startHotseat(level, turn, poolName) {
    poolName = poolName || (hotseat && hotseat.poolName) || 'lv';
    var pool = poolFor(poolName);
    var keepT1 = (hotseat && hotseat.level === level && hotseat.poolName === poolName) ? hotseat.t1 : 0;
    hotseat = { level: level, turn: turn || 1, t1: keepT1, poolName: poolName };
    dailyMode = null;
    resetRunState();
    G.startRun(runOptsFor({ start: level, pool: pool }));
    G.coins = SAVE.data.coins;
    ghostRec = null; ghostPlan = null;
    hideOverlay();
    phase = 'intro'; introT = 90;
    prevPX = G.player.x; prevPY = G.player.y;
    updateHud();
  }
  function showHotseatResult(sum) {
    var html = '<div class="panel">';
    if (hotseat.turn === 1) {
      hotseat.t1 = sum.time;
      html += '<h2>Игрок 1 — финиш!</h2>' +
        '<p class="big">' + fmtTime(sum.time) + '</p>' +
        '<p>Теперь та же глава для игрока 2.</p>' +
        '<button data-action="hotseat-next">Ход игрока 2&nbsp;' + kb('Enter') + '</button>' +
        '<button data-action="title">В меню&nbsp;' + kb('Esc') + '</button></div>';
    } else {
      var t1 = hotseat.t1, t2 = sum.time;
      var who = t1 <= t2 ? 'Игрок 1' : 'Игрок 2';
      var hl = poolFor(hotseat.poolName)[hotseat.level];
      html += '<h2 class="good">' + who + ' победил!</h2>' +
        '<p class="big">Игрок 1: ' + fmtTime(t1) + ' &nbsp;·&nbsp; Игрок 2: ' + fmtTime(t2) + '</p>' +
        '<p>«' + hl.name + '»</p>' +
        '<button data-action="hotseat-again">Ещё раз&nbsp;' + kb('Enter') + '</button>' +
        '<button data-action="title">В меню&nbsp;' + kb('Esc') + '</button></div>';
    }
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
    updateHud();
  }
  function hotseatNext() { startHotseat(hotseat.level, hotseat.turn + 1); }

  // ---------- дуэль по сети ----------
  function showNetMsg(text) {
    overlay.innerHTML = '<div class="panel"><h2>Дуэль по сети</h2>' +
      '<p class="big">' + text + '</p>' +
      '<p class="tiny">Нужен запущенный релей: <b>node server/relay.mjs</b> (порт 8787)</p>' +
      '<button data-action="back">Назад' + kb('Esc') + '</button></div>';
    overlay.classList.remove('hidden');
  }
  function showNet() {
    phase = 'net';
    overlay.innerHTML = '<div class="panel"><h2>Дуэль по сети</h2>' +
      '<p class="hint">Два игрока на разных компьютерах играют одну арену на время. ' +
      'Кто быстрее пройдёт — тот победил. Создай комнату и дай другу код из 4 символов.</p>' +
      (isNative ? '<p class="hint">В приложении дуэль недоступна — она работает в браузерной версии, на сайте игры.</p>' : '') +
      '<button data-action="net-create">Создать комнату</button>' +
      '<p class="sub">или войди по коду друга:</p>' +
      '<input id="net-code" class="code-input" maxlength="4" placeholder="КОД" aria-label="Код комнаты" autocomplete="off">' +
      '<button data-action="net-join">Войти</button>' +
      '<button data-action="back">Назад' + kb('Esc') + '</button></div>';
    overlay.classList.remove('hidden');
  }
  function netCreate() {
    var arena = ARENAS.length ? Math.floor(Math.random() * ARENAS.length) : 0;
    LRNet.create(arena).then(function (r) {
      if (!r || !r.ok) { showNetMsg('Сервер не ответил.'); return; }
      net = { code: r.code, arena: r.arena, playing: false, time: 0, sent: false };
      showNetRoom();
    }).catch(function () { showNetMsg('Сервер недоступен.'); });
  }
  function netJoinFromInput() {
    var inp = document.getElementById('net-code');
    var code = (inp && inp.value ? inp.value : '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (code.length !== 4) { showNetMsg('Нужен код из 4 символов.'); return; }
    LRNet.join(code).then(function (r) {
      if (!r || !r.ok) { showNetMsg('Комната не найдена' + (r && r.error ? ': ' + r.error : '')); return; }
      net = { code: code, arena: r.arena, playing: false, time: 0, sent: false };
      showNetRoom();
    }).catch(function () { showNetMsg('Сервер недоступен.'); });
  }
  function showNetRoom() {
    phase = 'net';
    overlay.innerHTML = '<div class="panel"><h2>Комната</h2>' +
      '<p class="big code-big">' + net.code + '</p>' +
      '<p class="sub">арена: «' + ARENAS[net.arena].name + '»</p>' +
      '<p id="net-joined" class="sub">Соперник ещё не вошёл…</p>' +
      '<p class="hint">Скажи код другу. Когда он войдёт — жми «Играть». ' +
      'Результат засчитается, когда оба пройдут арену.</p>' +
      '<button data-action="net-play">Играть&nbsp;' + kb('Enter') + '</button>' +
      '<button data-action="back">Назад' + kb('Esc') + '</button></div>';
    overlay.classList.remove('hidden');
    netPollJoin();
  }
  // ждём, пока в комнату войдёт второй игрок
  function netPollJoin() {
    if (!net || !net.code || net.playing) return;
    var code = net.code;
    LRNet.poll(code).then(function (r) {
      if (!net || net.code !== code || net.playing) return;
      var el = document.getElementById('net-joined');
      if (el && r && r.ok && r.joined) { el.textContent = 'Соперник в комнате ✓ — можно играть'; el.style.color = '#2c7a3a'; return; }
      setTimeout(netPollJoin, 2000);
    }).catch(function () { setTimeout(netPollJoin, 3000); });
  }
  function netPlay() {
    net.playing = true; net.sent = false;
    startRun({ start: net.arena, pool: ARENAS });
  }
  function showNetResult(sum) {
    net.time = sum.time;
    if (!net.sent) { net.sent = true; LRNet.sendResult(net.code, sum.time); }
    overlay.innerHTML = '<div class="panel"><h2>Дуэль по сети</h2>' +
      '<p class="big">Твоё время: ' + fmtTime(sum.time) + '</p>' +
      '<p id="net-status" class="big">Ждём соперника…</p>' +
      '<p class="tiny">Комната ' + net.code + '</p>' +
      '<button data-action="net-create">Новая комната</button>' +
      '<button data-action="title">В меню' + kb('Esc') + '</button></div>';
    overlay.classList.remove('hidden');
    netPollResult();
  }
  function netPollResult() {
    if (!net || !net.playing) return;
    var code = net.code;
    LRNet.poll(code).then(function (r) {
      if (!net || net.code !== code) return;
      var st = document.getElementById('net-status');
      if (r && r.ok && r.results && r.results.length >= 2) {
        var a = r.results[0], b = r.results[1];
        var other = (a === net.time) ? b : a;
        if (st) {
          if (a === b) st.textContent = 'Ничья: ' + fmtTime(a) + ' у обоих!';
          else if (other >= net.time) st.textContent = 'Ты победил! Соперник: ' + fmtTime(other);
          else st.textContent = 'Ты уступил: соперник ' + fmtTime(other);
        }
        return;
      }
      setTimeout(netPollResult, 1500);
    }).catch(function () { setTimeout(netPollResult, 3000); });
  }

  // ---------- нажатия ----------
  function onKey(k) {
    if (phase === 'net') {
      if (k === 'esc') { goTitle(); return; }
      if (k === 'ok' || k === 'use') {
        var inp = document.getElementById('net-code');
        if (inp && inp.value && inp.value.trim()) { netJoinFromInput(); return; }
        if (net && net.code) netPlay(); else netCreate();
      }
      return;
    }
    if (phase === 'title') {
      if (k === 'ok' || k === 'use') startRun({ start: SAVE.data.lastLevel || 0 });
      else if (k === 'mute') { soundOn = !soundOn; SAVE.data.sound = soundOn; SAVE.flush(); showTitle(); }
      return;
    }
    if (phase === 'map' || phase === 'hotseat') {
      var total = phase === 'map' ? LEVELS.length : (LEVELS.length + ARENAS.length);
      if (mapSel >= total) mapSel = 0;
      if (k === 'up' || k === 'down') {
        mapSel = (mapSel + (k === 'up' ? total - 1 : 1)) % total;
        if (phase === 'map') showMap(); else showHotseat();
      } else if (k === 'ok' || k === 'use') pickLevel(mapSel);
      else if (k === 'esc') goBack();
      return;
    }
    if (phase === 'shop') {
      var list = shopTab === 0 ? UPGRADES : SHOP_USE;
      if (k === 'up') { shopIdx = (shopIdx + list.length - 1) % list.length; shopMsg = ''; renderShop(); }
      else if (k === 'down') { shopIdx = (shopIdx + 1) % list.length; shopMsg = ''; renderShop(); }
      else if (k === 'left') { if (shopTab !== 0) { shopTab = 0; shopIdx = 0; shopMsg = ''; renderShop(); } }
      else if (k === 'right') { if (shopTab !== 1) { shopTab = 1; shopIdx = 0; shopMsg = ''; renderShop(); } }
      else if (k === 'next') leaveShop();
      else if (k === 'ok' || k === 'use') {
        if (shopTab === 0) buyUpgrade(UPGRADES[shopIdx].id);
        else tryBuy(SHOP_USE[shopIdx].id);
      } else if (k === 'esc') goBack();
      return;
    }
    if (phase === 'notes' || phase === 'awards' || phase === 'howto' || phase === 'daily') {
      if (k === 'esc') { goBack(); return; }
      if (phase === 'daily' && (k === 'ok' || k === 'use') && !SAVE.dailyDone()) { startDaily(); return; }
      return;
    }
    if (phase === 'clear') {
      if (k === 'esc') { goTitle(); return; }
      if (k === 'ok' || k === 'use' || k === 'next') {
        if (hotseat) { if (hotseat.turn === 1) hotseatNext(); else startHotseat(hotseat.level); }
        else if (dailyMode) goTitle();
        else openShop('clear');
      }
      return;
    }
    if (phase === 'gameover' || phase === 'win') {
      if (k === 'esc') { goTitle(); return; }
      if (k === 'ok' || k === 'use') {
        if (phase === 'gameover') startRun({ start: G.levelIndex });
        else goTitle();
      }
      return;
    }
    if (phase === 'play') {
      if (noItemHint(k)) return;
      if (k === 'mute') { soundOn = !soundOn; SAVE.data.sound = soundOn; SAVE.flush(); }
      else if (k === 'pause') showPause(!paused);
      else if (k === 'esc') showPause(!paused);
      else if (k === 'restart') restartLevel();
    }
  }

  // ---------- HUD ----------
  var hudCache = {};
  function setText(id, val) {
    if (hudCache[id] === val) return;
    hudCache[id] = val;
    var el = document.getElementById(id);
    if (el) el.textContent = val;
  }
  function goalText() {
    if (!G.grid || !G.player) return '—';
    if (G.exitOpen) return 'ЛЮК ОТКРЫТ — наверх! ↥';
    var parts = [];
    if (G.goldTotal) parts.push('золото ' + G.goldTaken + '/' + G.goldTotal);
    if (G.gemTotal) parts.push('самоцвет ' + G.gemTaken + '/' + G.gemTotal);
    if (G.keyTotal) parts.push(G.keyLeft > 0 ? 'ключ ✗' : 'ключ ✓');
    return parts.length ? parts.join(' · ') : '—';
  }
  function updateHud() {
    setText('hud-level', (G.levelIndex + 1) + ' / ' + (G.pool || LEVELS).length);
    setText('hud-score', String(G.score));
    setText('hud-coins', String(G.coins));
    setText('hud-lives', String(Math.max(0, G.lives)));
    setText('hud-goal', goalText());
    var inv = [];
    if (G.inv.pickaxe) inv.push('кирка');
    if (G.inv.helmet) inv.push('каска×' + G.inv.helmet);
    if (G.inv.dynamite) inv.push('динамит×' + G.inv.dynamite);
    if (G.inv.laser) inv.push('луч×' + G.inv.laser);
    if (G.inv.boots) inv.push('сапоги');
    setText('hud-inv', inv.length ? inv.join(', ') : '—');
    var lvNow = (G.pool || LEVELS)[G.levelIndex];
    setText('hud-lvlname', lvNow ? (lvNow.chapter || lvNow.name) : '');
    var goalEl = document.getElementById('hud-goal');
    if (goalEl) goalEl.classList.toggle('open', !!G.exitOpen);
  }

  // ---------- цикл ----------
  // запись позиции игрока для призрака: [длительность, клетка, ...]
  function recordGhostFrame() {
    if (!ghostRec) return;
    var p = G.player;
    if (!p || p.state === 'dead') return;
    var cell = Math.floor(p.x / CELL) + Math.floor(p.y / CELL) * COLS;
    var n = ghostRec.length;
    if (n >= 2 && ghostRec[n - 1] === cell) ghostRec[n - 2]++;
    else ghostRec.push(1, cell);
  }

  function tick() {
    consumeEvents();
    if (REDUCED && G.shake) G.shake = 0;      // без тряски экрана при reduced-motion
    if (toastT > 0) toastT--;
    if (phase === 'intro') {
      introT--;
      if (introT <= 0) phase = 'play';
    } else if (phase === 'play') {
      if (!paused) {
        G.update(snapshotInput());
        if (G.state === 'dead') phase = 'dead';
        else if (G.state === 'clear') { G.finishLevel(); showClear(); }
        else recordGhostFrame();
      }
    } else if (phase === 'dead') {
      G.update(snapshotInput());
      if (G.deathT <= 0) {
        var res = G.afterDeath();
        if (res === 'retry') {
          // половина собранных монет вернулась — сразу в сохранение
          SAVE.data.coins = G.coins;
          SAVE.flush();
          resetRunState();
          beginGhost(G.levelIndex);
          phase = 'intro'; introT = 100;
          prevPX = G.player.x; prevPY = G.player.y;
          updateHud();
        } else { phase = 'gameover'; showGameOver(); }
      }
    }
    updateHud();
    for (var k in edge) edge[k] = false;
  }

  // адаптивное качество: если кадры стабильно не успевают — понижаем разрешение холста (минимум Q=2)
  var slowMs = 0;
  function lowerQuality() {
    if (Q <= 2) return false;
    Q = Q - 1;
    LRArt.setScale(Q);
    tiles = LRArt.makeTiles(); spr = LRArt.makeSprites();
    canvas.width = Math.round(W * Q); canvas.height = Math.round(H * Q);
    bgCache = null; bgLevel = -1;
    return true;
  }

  function loop(now) {
    if (!lastTime) lastTime = now;
    var dt = Math.min(120, now - lastTime);
    lastTime = now;
    acc += dt;
    var guard = 0;
    while (acc >= STEP && guard < 8) { acc -= STEP; tick(); guard++; }
    if (acc > STEP * 8) acc = 0;
    // в паузе поле не перерисовываем (экономия батареи): оверлей и так поверх
    if (!(paused && phase === 'play')) render();
    // контроль частоты кадров (не считаем паузу и скрытую вкладку)
    if (!paused && !document.hidden && (phase === 'play' || phase === 'dead' || phase === 'intro')) {
      if (dt > 24) slowMs += dt; else slowMs = Math.max(0, slowMs - dt * 0.5);
      if (slowMs > 3000 && lowerQuality()) slowMs = 0;
    } else slowMs = 0;
    requestAnimationFrame(loop);
  }

  // ---------- отрисовка ----------
  function render() {
    drawField();
    if (phase === 'intro') drawIntro();
    drawToast();
  }

  // призрак: клетка лучшего забега на данном кадре
  function ghostCellAt(frame) {
    if (!ghostPlan) return null;
    var t = 0;
    for (var i = 0; i < ghostPlan.length; i += 2) {
      t += ghostPlan[i];
      if (frame < t) return ghostPlan[i + 1];
    }
    return null;
  }
  function drawGhost() {
    if (!ghostPlan || hotseat) return;
    if (phase !== 'play' && phase !== 'intro') return;
    var cell = ghostCellAt(G.levelTime);
    if (cell === null) return;
    var c = cell % COLS, r = Math.floor(cell / COLS);
    ctx.save();
    ctx.globalAlpha = 0.30;
    ctx.drawImage(spr.player.R.idle, Math.round(c * CELL * K), Math.round(r * CELL * K), S, S);
    ctx.restore();
  }

  function drawToast() {
    if (toastT <= 0 || !toastText) return;
    ctx.save();
    ctx.setTransform(Q, 0, 0, Q, 0, 0);
    ctx.globalAlpha = Math.min(1, toastT / 30);
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px "Trebuchet MS", system-ui, sans-serif';
    var w = ctx.measureText(toastText).width + 36;
    var x = W / 2 - w / 2, y = H - 44;
    ctx.fillStyle = 'rgba(18,30,52,0.84)';
    LRArt.rr(ctx, x, y, w, 30, 12); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(toastText, W / 2, y + 20);
    ctx.restore();
  }

  function solidish(t) { return t === T.BRICK || t === T.STONE || (t === T.EXIT && !G.exitOpen); }

  function drawField() {
    ctx.setTransform(Q, 0, 0, Q, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // спрайты нарисованы в 4× разрешении (96×96 на клетку) — блитим со сглаживанием
    ctx.imageSmoothingEnabled = true;

    if (bgLevel !== G.levelIndex || !bgCache) {
      bgCache = LRArt.makeBackground(G.levelIndex);
      bgLevel = G.levelIndex;
    }
    ctx.drawImage(bgCache.sky, 0, 0, W, H);
    for (var li = 0; li < bgCache.layers.length; li++) {
      var L = bgCache.layers[li];
      if (!L.speed) { ctx.drawImage(L.cv, 0, 0, W, H); continue; }   // фон статичный
      var off = Math.floor(G.time * L.speed) % W;
      if (off < 0) off += W;
      ctx.drawImage(L.cv, -off, 0, W, H);
      ctx.drawImage(L.cv, W - off, 0, W, H);
    }
    if (!G.grid) return;

    if (G.shake > 0) {
      var amp = Math.min(4, G.shake * 0.35);
      ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
    }

    drawTiles();
    drawEffectsUnder();
    drawGhost();
    drawEnemies();
    drawPlayer();
    ctx.imageSmoothingEnabled = true;
    drawEffectsOver();
    drawLight();
    drawBanner();
  }

  function drawTiles() {
    var time = G.time;
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var key = r * COLS + c;
        var t = G.grid[key];
        var x = c * S, y = r * S;
        if (t === T.BRICK) {
          var bv = (c * 5 + r * 7 + ((c * r) % 5)) % 3;
          var exposed = r === 0 || !solidish(G.grid[(r - 1) * COLS + c]);
          ctx.drawImage(tiles.bricks[exposed ? 'top' : 'fill'][bv], x, y, S, S);
        }
        else if (t === T.STONE) ctx.drawImage(tiles.stone, x, y, S, S);
        else if (t === T.LADDER) ctx.drawImage(tiles.ladder, x, y, S, S);
        else if (t === T.ROPE) ctx.drawImage(tiles.rope, x, y, S, S);
        else if (t === T.EXIT) ctx.drawImage(G.exitOpen ? tiles.exitOpen : tiles.exitClosed, x, y, S, S);
        else if (t === T.GOLD) ctx.drawImage(tiles.gold, x, y + Math.sin((time + c * 13 + r * 7) / 16) * 1.4, S, S);
        else if (t === T.GEM) ctx.drawImage(tiles.gem, x, y + Math.sin((time + c * 11) / 15) * 1.8, S, S);
        else if (t === T.KEY) ctx.drawImage(tiles.key, x, y + Math.sin((time + c * 17) / 14) * 1.6, S, S);
        else if (t === T.HEART) ctx.drawImage(tiles.heart, x, y + Math.abs(Math.sin((time + c * 9) / 18)) * -2.4, S, S);
        else if (t === T.CHEST) ctx.drawImage(tiles.chest, x, y, S, S);
        if (G.holes && G.holes.has(key)) ctx.drawImage(tiles.hole, x, y, S, S);
      }
    }
  }

  // мягкая тень-подложка у героя (чтобы читался на любом фоне)
  function softShadow(x, y) {
    ctx.save();
    ctx.fillStyle = 'rgba(10,20,40,0.18)';
    ctx.beginPath();
    ctx.ellipse(x + S / 2, y + S - 1, S * 0.34, 3.5, 0, 0, 7);
    ctx.fill();
    ctx.restore();
  }

  function drawEffectsUnder() {
    for (var i = 0; i < G.effects.length; i++) {
      var fx = G.effects[i];
      var x = fx.x * K, y = fx.y * K, cx = x + S / 2, cy = y + S / 2;
      if (fx.type === 'boom') {
        var k = 28 - fx.t, rad = 6 + k * 2.3, a = fx.t / 28;
        ctx.strokeStyle = 'rgba(255,150,40,' + a + ')'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,232,130,' + a + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, rad * 0.62, 0, 7); ctx.stroke();
        for (var j = 0; j < 12; j++) {
          var ang = j * Math.PI / 6 + 0.3;
          ctx.fillStyle = 'rgba(255,190,90,' + a + ')';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ang) * rad * 1.25, cy + Math.sin(ang) * rad * 1.25, 2.2, 0, 7);
          ctx.fill();
        }
      } else if (fx.type === 'laser') {
        var x0 = fx.dir > 0 ? cx : cx - fx.len * S;
        var al = Math.min(1, fx.t / 14);
        ctx.fillStyle = 'rgba(255,80,80,' + (al * 0.85) + ')';
        ctx.fillRect(x0, cy - 3, fx.len * S, 6);
        ctx.fillStyle = 'rgba(255,225,225,' + al + ')';
        ctx.fillRect(x0, cy - 1, fx.len * S, 2);
      } else if (fx.type === 'open') {
        var kk = 34 - fx.t;
        ctx.strokeStyle = 'rgba(130,255,190,' + (fx.t / 34) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, 8 + kk * 2.6, 0, 7); ctx.stroke();
        ctx.strokeStyle = 'rgba(220,255,235,' + (fx.t / 40) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, 4 + kk * 1.6, 0, 7); ctx.stroke();
      } else if (fx.type === 'dig') {
        var d = fx.t / 14;
        ctx.strokeStyle = 'rgba(200,220,255,' + (0.5 * d) + ')'; ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - S / 2 + 1.5, cy - S / 2 + 1.5, S - 3, S - 3);
      }
    }
  }

  function drawEnemies() {
    if (!G.enemies) return;
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (e.state === 'dead') continue;
      var set = e.dir < 0 ? spr.enemy.L : spr.enemy.R;
      var frame = 'idle';
      if (e.state === 'walk' || e.state === 'knock') frame = (Math.floor(e.anim / 6) % 2) ? 'walk1' : 'walk2';
      else if (e.state === 'climb') frame = (Math.floor(e.anim / 6) % 2) ? 'climb1' : 'climb2';
      else if (e.state === 'fall') frame = 'fall';
      var dx = Math.round(e.x * K), dy = Math.round(e.y * K);

      if (e.state === 'stunned') {
        ctx.globalAlpha = 0.92;
        ctx.drawImage(set['idle'], Math.round(dx + Math.sin(G.time * 0.5) * 1.2), dy, S, S);
        ctx.globalAlpha = 1;
        var t = G.time * 0.09;
        for (var k = 0; k < 3; k++) {
          var a = t + k * 2.1;
          ctx.fillStyle = '#ffe36a';
          ctx.beginPath();
          ctx.arc(dx + S / 2 + Math.cos(a) * 9, dy + 1 + Math.sin(a) * 3, 1.8, 0, 7);
          ctx.fill();
        }
        continue;
      }
      if (e.state === 'trapped') ctx.globalAlpha = 0.8;
      ctx.drawImage(set[frame], dx, dy, S, S);
      ctx.globalAlpha = 1;
    }
  }

  function drawPlayer() {
    var p = G.player;
    if (!p) return;
    var set = p.dir < 0 ? spr.player.L : spr.player.R;
    var frame = 'idle';
    if (p.state === 'dead') frame = 'dead';
    else if (p.state === 'climb') frame = (Math.floor(p.anim / 6) % 2) ? 'climb1' : 'climb2';
    else if (p.state === 'dig') frame = 'dig';
    else if (p.state === 'fall') frame = 'fall';
    else if (p.state === 'pit') frame = 'swim';
    else if (p.swing > 0) frame = 'dig';
    else {
      var moved = Math.abs(p.x - prevPX) + Math.abs(p.y - prevPY) > 0.2;
      if (moved) frame = (Math.floor(p.anim / 5) % 2) ? 'walk1' : 'walk2';
    }
    prevPX = p.x; prevPY = p.y;

    var x = Math.round(p.x * K), y = Math.round(p.y * K);
    softShadow(x, y);
    if (p.invuln > 0 && p.state !== 'dead' && (G.time >> 2) % 2 === 0) ctx.globalAlpha = 0.6;
    ctx.drawImage(set[frame], x, y, S, S);
    ctx.globalAlpha = 1;

    if (G.inv.helmet > 0 && p.state !== 'dead') {
      ctx.fillStyle = 'rgba(255,225,110,0.95)';
      ctx.beginPath(); ctx.arc(x + S / 2 + 4.5, y + 3.5, 2.2, 0, 7); ctx.fill();
    }
  }

  function drawEffectsOver() {
    for (var i = 0; i < G.effects.length; i++) {
      var fx = G.effects[i];
      var x = fx.x * K, y = fx.y * K, cx = x + S / 2, cy = y + S / 2;
      var ratio, j, a, rad;
      if (fx.type === 'gold') {
        ratio = fx.t / 22;
        for (j = 0; j < 8; j++) {
          a = j * Math.PI / 4 + (fx.t % 7) * 0.12;
          rad = (1 - ratio) * 22;
          ctx.fillStyle = 'rgba(255,226,120,' + ratio + ')';
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad - (1 - ratio) * 7, 2.4 * ratio + 0.5, 0, 7); ctx.fill();
        }
      } else if (fx.type === 'gem') {
        ratio = fx.t / 22;
        for (j = 0; j < 10; j++) {
          a = j * Math.PI / 5;
          rad = (1 - ratio) * 28;
          ctx.fillStyle = 'rgba(120,235,255,' + ratio + ')';
          ctx.beginPath();
          var px2 = cx + Math.cos(a) * rad, py2 = cy + Math.sin(a) * rad;
          ctx.moveTo(px2, py2 - 3 * ratio - 1); ctx.lineTo(px2 + 2 * ratio + 0.8, py2);
          ctx.lineTo(px2, py2 + 3 * ratio + 1); ctx.lineTo(px2 - 2 * ratio - 0.8, py2);
          ctx.closePath(); ctx.fill();
        }
      } else if (fx.type === 'key' || fx.type === 'chest') {
        ratio = fx.t / 22;
        for (j = 0; j < 6; j++) {
          a = -Math.PI / 2 + (j - 2.5) * 0.34;
          rad = (1 - ratio) * 26;
          ctx.fillStyle = (fx.type === 'key' ? 'rgba(255,240,160,' : 'rgba(255,210,90,') + ratio + ')';
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 2.4, 0, 7); ctx.fill();
        }
      } else if (fx.type === 'heart') {
        ratio = fx.t / 26;
        for (j = 0; j < 4; j++) {
          ctx.fillStyle = 'rgba(255,140,170,' + ratio + ')';
          ctx.beginPath(); ctx.arc(cx + (j - 1.5) * 7, cy - (1 - ratio) * 26 - j * 2, 2.4, 0, 7); ctx.fill();
        }
      } else if (fx.type === 'heal') {
        ratio = fx.t / 26;
        ctx.strokeStyle = 'rgba(255,150,180,' + ratio + ')'; ctx.lineWidth = 2.4;
        for (j = 0; j < 3; j++) {
          var hx = cx + (j - 1) * 10, hy = cy - (1 - ratio) * 22 - j * 3;
          ctx.beginPath(); ctx.moveTo(hx - 3, hy); ctx.lineTo(hx + 3, hy);
          ctx.moveTo(hx, hy - 3); ctx.lineTo(hx, hy + 3); ctx.stroke();
        }
      } else if (fx.type === 'poof') {
        ratio = fx.t / 24;
        for (j = 0; j < 9; j++) {
          a = j * Math.PI * 2 / 9 + 0.4;
          rad = (1 - ratio) * 24;
          ctx.fillStyle = 'rgba(140,235,150,' + (ratio * 0.9) + ')';
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 3 * ratio + 1, 0, 7); ctx.fill();
        }
      } else if (fx.type === 'dust') {
        ratio = fx.t / 22;
        for (j = 0; j < 5; j++) {
          ctx.fillStyle = 'rgba(170,185,225,' + (ratio * 0.55) + ')';
          ctx.beginPath();
          ctx.arc(cx + (j - 2) * 4.4, cy + 4 - (1 - ratio) * 12 - j, 3.2 * ratio + 1, 0, 7); ctx.fill();
        }
      } else if (fx.type === 'flash') {
        ratio = fx.t / 16;
        ctx.strokeStyle = 'rgba(255,255,255,' + ratio + ')'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(cx, cy, 6 + (1 - ratio) * 16, 0, 7); ctx.stroke();
      } else if (fx.type === 'spark') {
        ratio = fx.t / 18;
        ctx.strokeStyle = 'rgba(255,250,210,' + ratio + ')'; ctx.lineWidth = 2;
        for (j = 0; j < 5; j++) {
          a = -0.9 + j * 0.45;
          var sx = cx + Math.cos(a) * (6 + (1 - ratio) * 16) * (fx.dir || 1);
          var sy = cy + Math.sin(a) * (6 + (1 - ratio) * 16);
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * 5 * (fx.dir || 1), sy + Math.sin(a) * 5); ctx.stroke();
        }
      } else if (fx.type === 'swing') {
        var kk = 1 - fx.t / 16, dir = fx.dir || 1;
        var mid = dir > 0 ? 0 : Math.PI;
        ctx.strokeStyle = 'rgba(226,238,255,' + (1 - kk) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx + dir * 6, cy, 9 + kk * 5, mid - 0.85, mid + 0.85); ctx.stroke();
      } else if (fx.type === 'death') {
        ratio = fx.t / 30;
        ctx.strokeStyle = 'rgba(255,90,90,' + ratio + ')'; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy - 8); ctx.lineTo(cx + 8, cy + 8);
        ctx.moveTo(cx + 8, cy - 8); ctx.lineTo(cx - 8, cy + 8);
        ctx.stroke();
      }
    }
  }

  function glowAt(x, y, rad, color) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  function drawLight() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // мягкий тёплый свет героя (он же фонарь) — лёгкий, не темнит день
    var p = G.player;
    if (p && p.state !== 'dead') {
      var cx = p.x * K + S / 2, cy = p.y * K + S / 2;
      var g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 70);
      g.addColorStop(0, 'rgba(255,240,190,0.10)');
      g.addColorStop(1, 'rgba(255,220,140,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 70, cy - 70, 140, 140);
    }

    // пульсация самоцветов, золота и открытого люка
    var pulse = 0.5 + 0.5 * Math.sin(G.time * 0.08);
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var t = G.grid[r * COLS + c];
        if (t === T.GEM) glowAt(c * S + S / 2, r * S + S / 2, 36, 'rgba(110,230,255,' + (0.10 + 0.10 * pulse) + ')');
        else if (t === T.GOLD) glowAt(c * S + S / 2, r * S + S / 2, 22, 'rgba(255,200,90,0.09)');
        else if (t === T.KEY) glowAt(c * S + S / 2, r * S + S / 2, 26, 'rgba(255,225,120,' + (0.08 + 0.06 * pulse) + ')');
      }
    }
    if (G.exitOpen) {
      var ex = G.exitCell.c * S + S / 2, ey = G.exitCell.r * S + S / 2;
      glowAt(ex, ey, 58 + pulse * 14, 'rgba(90,255,165,' + (0.22 + 0.16 * pulse) + ')');
    }
    ctx.restore();
  }

  function drawBanner() {
    if (!G.banner) return;
    var a = Math.min(1, G.banner.t / 40);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px "Trebuchet MS", system-ui, sans-serif';
    var w = ctx.measureText(G.banner.text).width + 46;
    var x = W / 2 - w / 2, y = 58;
    ctx.fillStyle = 'rgba(20,40,30,0.22)';
    LRArt.rr(ctx, x + 2, y + 3, w, 40, 14); ctx.fill();
    ctx.fillStyle = '#25b05a';
    LRArt.rr(ctx, x, y, w, 40, 14); ctx.fill();
    ctx.strokeStyle = '#fff8d8'; ctx.lineWidth = 3;
    LRArt.rr(ctx, x, y, w, 40, 14); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(G.banner.text, W / 2, y + 27);
    ctx.restore();
  }

  // перенос текста по словам под заданную ширину (текущий ctx.font)
  function wrapText(text, maxWidth) {
    var words = String(text || '').split(' ');
    var lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (cur && ctx.measureText(test).width > maxWidth) { lines.push(cur); cur = words[i]; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawIntro() {
    var lv = (G.pool || LEVELS)[G.levelIndex];
    ctx.fillStyle = 'rgba(12,30,50,0.42)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';

    ctx.font = '14px "Trebuchet MS", system-ui, sans-serif';
    var hintLines = wrapText(lv.hint, 272);
    ctx.font = 'italic 13px "Trebuchet MS", system-ui, sans-serif';
    var storyLines = lv.story ? wrapText(lv.story.line + ' — ' + lv.story.who, 272) : [];

    var items = [];
    if (G.goldTotal) items.push('золото ' + G.goldTotal);
    if (G.gemTotal) items.push('самоцвет ' + G.gemTotal);
    if (G.keyTotal) items.push('ключ');
    if (G.chestTotal) items.push('сундук');
    if (G.heartTotal) items.push('сердце');

    // карточка-табличка в мультяшном стиле (высота зависит от числа строк текста)
    var cw = 300, cxp = (W - cw) / 2, cyp = 48;
    var ch = 74 + hintLines.length * 17 + (storyLines.length ? 8 + storyLines.length * 16 : 0) + 26 + 24 + 26 + 24;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    LRArt.rr(ctx, cxp + 3, cyp + 5, cw, ch, 16); ctx.fill();
    ctx.fillStyle = '#fff6d8';
    LRArt.rr(ctx, cxp, cyp, cw, ch, 16); ctx.fill();
    ctx.strokeStyle = '#f0a030'; ctx.lineWidth = 4;
    LRArt.rr(ctx, cxp, cyp, cw, ch, 16); ctx.stroke();

    ctx.fillStyle = '#e8443a';
    ctx.font = 'bold 26px "Trebuchet MS", system-ui, sans-serif';
    var head = hotseat ? ('ХОД ИГРОКА ' + hotseat.turn)
      : (G.pool === ARENAS ? ('АРЕНА ' + (G.levelIndex + 1)) : ('ГЛАВА ' + (G.levelIndex + 1)));
    ctx.fillText(head, W / 2, cyp + 36);
    ctx.fillStyle = '#5a3410';
    ctx.font = 'bold 19px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText(lv.chapter || lv.name, W / 2, cyp + 62);
    ctx.fillStyle = '#8a6a3a';
    ctx.font = '12px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText(lv.chapter ? lv.name : '', W / 2, cyp + 78);

    ctx.fillStyle = '#8a6a3a';
    ctx.font = '14px "Trebuchet MS", system-ui, sans-serif';
    var hy = cyp + 100;
    for (var i = 0; i < hintLines.length; i++) ctx.fillText(hintLines[i], W / 2, hy + i * 17);
    var cy2 = hy + hintLines.length * 17 + 4;

    if (storyLines.length) {
      ctx.fillStyle = '#3a4a7a';
      ctx.font = 'italic 13px "Trebuchet MS", system-ui, sans-serif';
      for (var j = 0; j < storyLines.length; j++) ctx.fillText(storyLines[j], W / 2, cy2 + 12 + j * 16);
      cy2 += storyLines.length * 16 + 8;
    }

    ctx.fillStyle = '#2c7a3a';
    ctx.font = 'bold 14px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText(items.join('   ·   '), W / 2, cy2 + 14);
    ctx.fillStyle = '#7a5a3a';
    ctx.font = '13px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText('жизней: ' + G.lives + '    врагов: ' + G.enemies.length +
      (dailyMode ? '    · ' + MOD_LABEL[dailyMode] : ''), W / 2, cy2 + 38);
    ctx.fillStyle = '#b08a5a';
    ctx.fillText('готовься…', W / 2, cy2 + 60);
    ctx.textAlign = 'left';
  }

  // ---------- телефон: экранное управление ----------
  // предмета нет — не молчим, а подсказываем (возвращает true, если нажатие «впустую»)
  function noItemHint(k) {
    if (k === 'use' && !G.inv.pickaxe) { toast('Кирки нет — купи в Арсенале'); return true; }
    if (k === 'dyn' && !G.inv.dynamite) { toast('Динамита нет — купи в Арсенале'); return true; }
    if (k === 'laser' && !G.inv.laser) { toast('Луча нет — купи в Арсенале'); return true; }
    return false;
  }
  function bindTouch() {
    var el = document.getElementById('touch');
    if (!el || !IS_TOUCH) return;
    el.classList.remove('hidden');
    var btns = el.querySelectorAll('[data-touch]');
    function down(ev) {
      ev.preventDefault();
      var b = ev.currentTarget;
      var k = b.getAttribute('data-touch');
      b.classList.add('on');
      if (k === 'pause') { onKey('pause'); return; }
      if (phase === 'play' && noItemHint(k)) return;
      if (k === 'left' || k === 'right' || k === 'up' || k === 'down') held[k] = true;
      else edge[k] = true;
    }
    function up(ev) {
      var b = ev.currentTarget;
      var k = b.getAttribute('data-touch');
      b.classList.remove('on');
      if (k === 'left' || k === 'right' || k === 'up' || k === 'down') held[k] = false;
    }
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('pointerdown', down, { passive: false });
      btns[i].addEventListener('pointerup', up);
      btns[i].addEventListener('pointercancel', up);
      btns[i].addEventListener('pointerleave', up);
      btns[i].addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
  }
  bindTouch();

  // установка как приложения (PWA) — только на https или localhost; внутри нативной обёртки (Capacitor) не нужна
  var isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  if (!isNative && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  // ушёл в фон (звонок, свернул) — пауза
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && phase === 'play' && !paused) showPause(true);
  });

  // ---------- старт ----------
  showTitle();
  requestAnimationFrame(loop);

  window.__LR = {
    get phase() { return phase; },
    get paused() { return paused; },
    get info() { return { level: G.levelIndex, state: G.state, exitOpen: G.exitOpen }; },
    get save() { return SAVE.data; },
    get coins() { return G.coins; },
    get hotseat() { return hotseat; },
    get daily() { return dailyMode; },
    get stars() { return lastStars; }
  };
})();
