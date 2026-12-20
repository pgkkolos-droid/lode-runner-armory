// js/rules.js — общие правила поля. Используются и движком (браузер), и валидатором уровней (node).
(function (root) {
  'use strict';

  var CELL = 16, COLS = 16, ROWS = 15;

  // Типы клеток. Числа — чтобы держать поле в Uint8Array.
  var T = {
    EMPTY: 0,
    BRICK: 1,   // кирпич — стена, которую можно копать
    STONE: 2,   // камень — стена, которую копать нельзя
    LADDER: 3,  // лестница
    ROPE: 4,    // перекладина (канат)
    GOLD: 5,    // золото (нужно для люка)
    EXIT: 6,    // люк выхода (пока закрыт — стена, когда открыт — как лестница)
    GEM: 7,     // самоцвет (нужен для люка)
    KEY: 8,     // ключ (нужен для люка, если он есть на уровне)
    HEART: 9,   // сердце (+1 жизнь)
    CHEST: 10   // сундук (+30 монет)
  };

  var CHARS = {
    '.': T.EMPTY, '#': T.BRICK, 'O': T.STONE, '=': T.LADDER,
    '-': T.ROPE, '$': T.GOLD, 'E': T.EXIT,
    '*': T.GEM, 'K': T.KEY, '+': T.HEART, 'C': T.CHEST
  };

  // что можно подобрать, что обязательно для открытия люка
  var COLLECT = [T.GOLD, T.GEM, T.KEY, T.HEART, T.CHEST];
  var REQUIRED = [T.GOLD, T.GEM, T.KEY];

  function isCollect(t) { return t === T.GOLD || t === T.GEM || t === T.KEY || t === T.HEART || t === T.CHEST; }
  function isRequired(t) { return t === T.GOLD || t === T.GEM || t === T.KEY; }

  function parseMap(rows) {
    var g = new Uint8Array(COLS * ROWS);
    for (var r = 0; r < ROWS; r++) {
      var line = rows[r] || '';
      for (var c = 0; c < COLS; c++) {
        var ch = line.charAt(c);
        g[r * COLS + c] = (CHARS[ch] === undefined) ? T.EMPTY : CHARS[ch];
      }
    }
    return g;
  }

  function isBrickOrStone(t) { return t === T.BRICK || t === T.STONE; }

  // Для поиска пути (BFS) выход считаем открытым.
  function tileAt(grid, c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1;
    return grid[r * COLS + c];
  }

  function solidAt(grid, c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return true; // края поля — стена/пол
    return isBrickOrStone(grid[r * COLS + c]);
  }

  // Стоит ли существо в клетке (c,r), если оно там оказалось:
  // лестница/канат держат, либо под клеткой твёрдый пол.
  function supportedAt(grid, c, r) {
    var t = tileAt(grid, c, r);
    if (t < 0) return false;
    if (t === T.LADDER || t === T.ROPE) return true;
    // (если под клеткой лестница — опоры нет: существо соскользнёт на лестницу)
    return solidAt(grid, c, r + 1);
  }

  // Из клетки без опоры падаем вниз по колонке, пока не появится опора.
  function fallTo(grid, c, r) {
    var rr = r;
    while (rr + 1 < ROWS) {
      rr++;
      if (supportedAt(grid, c, rr)) return rr;
    }
    return ROWS - 1;
  }

  // Соседи по правилам движения (для BFS врагов и для валидатора уровней).
  // air = существо в падении (клетка без опоры): можно падать дальше или подруливать.
  function neighbors(grid, c, r, air) {
    var out = [];

    if (air) {
      // в падении — только вниз (движок подруливать разрешает, но уровни
      // не должны требовать подруливания: считаем без него)
      var dn = tileAt(grid, c, r + 1);
      if (dn >= 0 && !isBrickOrStone(dn)) {
        out.push({ c: c, r: r + 1, air: !supportedAt(grid, c, r + 1), cost: 1 });
      }
      return out;
    }

    // влево / вправо: в клетку с опорой шагаем, в пустоту — падаем
    for (var d2 = -1; d2 <= 1; d2 += 2) {
      var c3 = c + d2;
      var t3 = tileAt(grid, c3, r);
      if (t3 < 0 || isBrickOrStone(t3)) continue;
      if (supportedAt(grid, c3, r)) out.push({ c: c3, r: r, air: false, cost: 1 });
      else out.push({ c: c3, r: r, air: true, cost: 3 });
    }

    // вверх — если над головой лестница или открытый выход
    var up = tileAt(grid, c, r - 1);
    if (up === T.LADDER || up === T.EXIT) {
      out.push({ c: c, r: r - 1, air: false, cost: 1 });
    }

    // вниз — по лестнице или падением
    var dn2 = tileAt(grid, c, r + 1);
    if (dn2 >= 0 && !isBrickOrStone(dn2)) {
      if (dn2 === T.LADDER || supportedAt(grid, c, r + 1)) {
        out.push({ c: c, r: r + 1, air: false, cost: 1 });
      } else {
        out.push({ c: c, r: r + 1, air: true, cost: 1 });
      }
    }

    return out;
  }

  root.LR = {
    CELL: CELL, COLS: COLS, ROWS: ROWS, T: T, CHARS: CHARS,
    COLLECT: COLLECT, REQUIRED: REQUIRED,
    isCollect: isCollect, isRequired: isRequired,
    parseMap: parseMap, isBrickOrStone: isBrickOrStone,
    tileAt: tileAt, solidAt: solidAt, supportedAt: supportedAt,
    fallTo: fallTo, neighbors: neighbors
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = root.LR;
})(typeof globalThis !== 'undefined' ? globalThis : this);
