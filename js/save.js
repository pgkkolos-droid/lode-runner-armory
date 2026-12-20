// js/save.js — сохранение прогресса в localStorage.
// Всё, что должно пережить закрытие вкладки: монеты, звёзды, рекорды,
// записки, постоянные апгрейды, достижения, ежедневная смена, звук.
(function (root) {
  'use strict';

  var KEY = 'lr_armory_v1';

  function defaults() {
    return {
      v: 1,
      coins: 0,
      stars: {},          // idx -> [1,1,0] (три звезды)
      best: {},           // idx -> кадры (лучшее время)
      notes: [],          // индексы открытых записок
      upgrades: {},       // id -> true
      ach: [],            // id полученных достижений
      daily: { streak: 0, lastDone: '', doneCount: 0 },
      lastLevel: 0,       // первая недопройденная глава
      sound: true,
      ghosts: {},         // idx -> запись лучшего забега [длительность, клетка, ...]
      chests: 0,          // сколько сундуков открыто (для достижения)
      hotseat: { p1: 0, p2: 0 }   // hot-seat «Гонка»: лучшие времена, кадры
    };
  }

  var d = defaults();
  var available = true;

  function load() {
    try {
      var raw = root.localStorage ? root.localStorage.getItem(KEY) : null;
      if (raw) {
        var o = JSON.parse(raw);
        if (o && o.v === 1) {
          var base = defaults();
          for (var k in base) if (base.hasOwnProperty(k) && o[k] !== undefined) base[k] = o[k];
          d = base;
        }
      }
    } catch (e) { available = false; }
    return d;
  }

  function flush() {
    try {
      if (root.localStorage) root.localStorage.setItem(KEY, JSON.stringify(d));
    } catch (e) { available = false; }
  }

  function reset() {
    d = defaults();
    flush();
    return d;
  }

  // ---------- даты ----------
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function dayStr(dt) {
    return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
  }
  function today() { return dayStr(new Date()); }
  function yesterday() {
    var dt = new Date();
    dt.setDate(dt.getDate() - 1);
    return dayStr(dt);
  }
  // номер дня (для выбора уровня и модификатора) — одинаковый для всех
  function dayNumber() {
    var dt = new Date();
    var u = Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate());
    return Math.floor(u / 86400000);
  }

  // ---------- звёзды и время ----------
  function starsOf(idx) {
    var s = d.stars[idx];
    return s && s.length === 3 ? s.slice() : [0, 0, 0];
  }
  function totalStars() {
    var n = 0;
    for (var k in d.stars) if (d.stars.hasOwnProperty(k)) {
      var s = d.stars[k];
      n += (s[0] ? 1 : 0) + (s[1] ? 1 : 0) + (s[2] ? 1 : 0);
    }
    return n;
  }
  // записать результат уровня: звёзды — по максимуму, время — по минимуму
  function recordLevel(idx, stars, frames) {
    var old = starsOf(idx);
    var merged = [
      old[0] || stars[0] ? 1 : 0,
      old[1] || stars[1] ? 1 : 0,
      old[2] || stars[2] ? 1 : 0
    ];
    d.stars[idx] = merged;
    var newBest = false;
    if (frames && (!d.best[idx] || frames < d.best[idx])) { d.best[idx] = frames; newBest = true; }
    // первая недопройденная глава
    var first = 0;
    while (first < 10 && d.stars[first] && d.stars[first][0]) first++;
    d.lastLevel = Math.min(first, 9);
    flush();
    return { stars: merged, newBest: newBest, best: d.best[idx] || 0 };
  }
  function bestOf(idx) { return d.best[idx] || 0; }

  // ---------- записки ----------
  function hasNote(idx) { return d.notes.indexOf(idx) >= 0; }
  function addNote(idx) {
    if (hasNote(idx)) return false;
    d.notes.push(idx);
    d.notes.sort(function (a, b) { return a - b; });
    flush();
    return true;
  }

  // ---------- достижения ----------
  function hasAch(id) { return d.ach.indexOf(id) >= 0; }
  function giveAch(id) {
    if (hasAch(id)) return false;
    d.ach.push(id);
    flush();
    return true;
  }

  // ---------- апгрейды и монеты ----------
  function hasUpg(id) { return !!d.upgrades[id]; }
  function setUpg(id) { d.upgrades[id] = true; flush(); }
  function addCoins(n) { d.coins += n; flush(); return d.coins; }

  // ---------- ежедневная смена ----------
  function dailyDone() { return d.daily.lastDone === today(); }
  function dailyComplete() {
    var t = today();
    if (d.daily.lastDone === t) return { streak: d.daily.streak, fresh: false };
    d.daily.streak = (d.daily.lastDone === yesterday()) ? d.daily.streak + 1 : 1;
    d.daily.lastDone = t;
    d.daily.doneCount++;
    flush();
    return { streak: d.daily.streak, fresh: true };
  }
  // серия «жива», если последний раз играли сегодня или вчера
  function streakAlive() {
    return d.daily.lastDone === today() || d.daily.lastDone === yesterday();
  }
  function streakShown() { return streakAlive() ? d.daily.streak : 0; }

  root.LRSave = {
    load: load, flush: flush, reset: reset,
    get data() { return d; },
    get available() { return available; },
    today: today, yesterday: yesterday, dayNumber: dayNumber,
    starsOf: starsOf, totalStars: totalStars, recordLevel: recordLevel, bestOf: bestOf,
    hasNote: hasNote, addNote: addNote,
    hasAch: hasAch, giveAch: giveAch,
    hasUpg: hasUpg, setUpg: setUpg, addCoins: addCoins,
    dailyDone: dailyDone, dailyComplete: dailyComplete,
    streakShown: streakShown
  };
})(window);
