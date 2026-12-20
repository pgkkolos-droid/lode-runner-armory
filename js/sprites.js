// js/sprites.js — «нарисованная» мультяшная графика в духе Rayman: чёткие обводки,
// градиенты, блики и мелкие детали. Тайлы и спрайты рисуются векторно в 4× разрешении
// (96×96 на клетку) и блитятся в клетку 24×24 — линии гладкие, а не пиксельные.
(function (root) {
  'use strict';

  var COLS = 16, ROWS = 15, S = 24, W = COLS * S, H = ROWS * S;
  var R = 4;            // внутреннее разрешение спрайтов/тайлов
  var RS = S * R;       // 96 px
  var BS = 2;           // разрешение фонов (×2 от арт-единиц)

  var C = {
    earth: '#c47a34', earthHi: '#e29c4e', earthDk: '#96501c', earthOut: '#5a2c0e',
    grass: '#5fce3a', grassHi: '#9af26e', grassDk: '#2f8a22', grassOut: '#1f5e16',
    pebble: '#ecc088',
    stone: '#9fb8d6', stoneHi: '#dceaf8', stoneDk: '#6484a8', stoneOut: '#33506e',
    wood: '#e09a44', woodHi: '#f8c47a', woodDk: '#a25e20', woodOut: '#5a3410',
    vine: '#45b02c', vineHi: '#8ae860', vineDk: '#22681a', vineOut: '#123a0c',
    coin: '#ffd23a', coinHi: '#fff6b4', coinLt: '#ffe98a', coinDk: '#c9861a', coinOut: '#7a4a08',
    gem: '#4fd6ff', gemHi: '#d4f8ff', gemDk: '#1a7fc0', gemOut: '#123c6a',
    heart: '#ff4d6d', heartHi: '#ffb0c2', heartDk: '#c02046', heartOut: '#5c0a1e',
    skin: '#ffd7a8', skinHi: '#ffeacb', skinDk: '#e2a878', skinOut: '#7a3e18',
    cap: '#e8443a', capHi: '#ff7a68', capDk: '#a82a22', capOut: '#6a1410',
    tunic: '#f7a531', tunicHi: '#ffc668', tunicDk: '#c47010', tunicOut: '#5a3206',
    pants: '#2fa8a0', pantsDk: '#1a6f6a', pantsOut: '#0c3a38',
    glove: '#ffffff', gloveSh: '#d2dbe8', gloveOut: '#38425a',
    boot: '#9a5226', bootHi: '#c47c46', bootOut: '#3a1a08',
    dark: '#2a1a2e',
    foe: '#a45cff', foeHi: '#d2a6ff', foeDk: '#6a34b8', foeOut: '#3a1466',
    tongue: '#ff7aa8', tooth: '#ffffff'
  };

  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = w || RS; c.height = h || RS;
    return c;
  }
  function rnd(seed) {
    var s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }
  // путь «скруглённый прямоугольник»
  function rrPath(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  function fs(g, fill, stroke, lw) {
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw == null ? 1 : lw; g.stroke(); }
  }
  function ell(g, cx, cy, rx, ry, fill, stroke, lw) {
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    fs(g, fill, stroke, lw);
  }
  function lin(g, x0, y0, x1, y1, stops) {
    var gr = g.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    return gr;
  }
  function rad(g, cx, cy, r0, r1, stops) {
    var gr = g.createRadialGradient(cx, cy, r0, cx, cy, r1);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    return gr;
  }
  // пятиконечная звезда
  function star(g, cx, cy, rOut, rIn, fill, stroke, lw) {
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var r = (i % 2 === 0) ? rOut : rIn;
      var px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); fs(g, fill, stroke, lw);
  }
  // холст 96×96, контекст сразу в арт-единицах 24×24
  function tile(fn) {
    var cv = mk(RS, RS), g = cv.getContext('2d');
    g.scale(R, R);
    g.lineJoin = 'round'; g.lineCap = 'round';
    fn(g);
    return cv;
  }

  // ---------- тайлы ----------
  function earthBody(g, withGrass, v) {
    rrPath(g, 0.55, 0.55, 22.9, 22.9, 4.6);
    g.fillStyle = lin(g, 0, 0, 0, 24, [[0, C.earthHi], [0.42, C.earth], [1, C.earthDk]]);
    g.fill();
    g.strokeStyle = withGrass ? C.earthOut : 'rgba(90,44,14,0.85)';
    g.lineWidth = withGrass ? 1.1 : 0.9;
    g.stroke();
    // объём: тень снизу, блик слева
    g.save(); rrPath(g, 0.55, 0.55, 22.9, 22.9, 4.6); g.clip();
    g.fillStyle = 'rgba(74,36,10,0.32)'; g.fillRect(0, 20.2, 24, 4);
    g.fillStyle = 'rgba(255,236,190,0.16)'; g.fillRect(1.2, 6, 2.4, 13);
    g.restore();
    // камешки
    ell(g, 7.2, 15.2, 1.9, 1.25, C.pebble, 'rgba(110,58,18,0.55)', 0.4);
    ell(g, 16.4, 17.5, 1.4, 0.95, C.pebble, 'rgba(110,58,18,0.55)', 0.4);
    ell(g, 11.4, 19.6, 0.95, 0.7, C.pebble);
    ell(g, 15.0, 12.2, 0.8, 0.55, 'rgba(255,230,180,0.55)');
    ell(g, 5.4, 10.6, 0.7, 0.5, 'rgba(80,40,12,0.45)');
    if (v === 1) { // трещина
      g.strokeStyle = 'rgba(70,34,8,0.8)'; g.lineWidth = 0.55; g.beginPath();
      g.moveTo(11.4, 8.6); g.lineTo(12.5, 11.2); g.lineTo(11.5, 13.6); g.lineTo(12.7, 15.8); g.stroke();
    }
    if (v === 2) { // выступ-камень
      ell(g, 14.6, 17.2, 2.2, 1.6, C.pebble, 'rgba(110,58,18,0.55)', 0.4);
      ell(g, 13.9, 16.7, 0.8, 0.5, 'rgba(255,240,210,0.7)');
    }
  }

  function earthTile(withGrass, v) {
    return tile(function (g) {
      earthBody(g, withGrass, v);
      if (!withGrass) {
        g.save(); rrPath(g, 0.55, 0.55, 22.9, 22.9, 4.6); g.clip();
        g.fillStyle = 'rgba(255,220,160,0.18)'; g.fillRect(1.5, 1.4, 21, 1.6);
        g.restore();
        return;
      }
      // трава: волнистый низ
      g.beginPath();
      g.moveTo(1.1, 6.6);
      g.quadraticCurveTo(3.2, 8.3, 5.4, 6.8);
      g.quadraticCurveTo(7.6, 5.6, 9.7, 7.0);
      g.quadraticCurveTo(11.9, 8.4, 14.1, 6.7);
      g.quadraticCurveTo(16.3, 5.4, 18.5, 7.0);
      g.quadraticCurveTo(20.6, 8.2, 23.0, 6.5);
      g.lineTo(23.0, 4.6); g.quadraticCurveTo(23.0, 1.1, 19.4, 1.1);
      g.lineTo(4.6, 1.1); g.quadraticCurveTo(1.0, 1.1, 1.1, 4.6);
      g.closePath();
      g.fillStyle = lin(g, 0, 1, 0, 8, [[0, C.grassHi], [0.55, C.grass], [1, C.grassDk]]);
      g.fill();
      g.strokeStyle = C.grassOut; g.lineWidth = 0.75; g.stroke();
      // блик и тень на траве
      g.strokeStyle = 'rgba(228,255,196,0.85)'; g.lineWidth = 0.6; g.beginPath();
      g.moveTo(3.0, 3.1); g.quadraticCurveTo(8, 2.2, 13.2, 2.7); g.stroke();
      g.strokeStyle = 'rgba(20,80,20,0.45)'; g.lineWidth = 0.5; g.beginPath();
      g.moveTo(9.7, 7.0); g.quadraticCurveTo(11.9, 8.4, 14.1, 6.7); g.stroke();
      // травинки
      g.strokeStyle = C.grassDk; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(6.6, 1.5); g.lineTo(6.1, 0.4); g.moveTo(17.2, 1.5); g.lineTo(17.8, 0.4); g.stroke();
      if (v === 2) { ell(g, 18.4, 2.8, 1.5, 1.5, '#ff8ac2', 'rgba(140,20,80,0.5)', 0.3); ell(g, 18.4, 2.8, 0.55, 0.55, '#fff2a0'); }
      if (v === 1) { ell(g, 5.0, 3.1, 1.25, 1.25, '#ffd85e', 'rgba(140,80,10,0.5)', 0.3); ell(g, 5.0, 3.1, 0.45, 0.45, '#fffbe0'); }
    });
  }

  function stoneTile() {
    return tile(function (g) {
      rrPath(g, 0.6, 0.6, 22.8, 22.8, 4.8);
      g.fillStyle = lin(g, 0, 0, 24, 24, [[0, C.stoneHi], [0.45, C.stone], [1, C.stoneDk]]);
      g.fill(); fs(g, null, C.stoneOut, 1.1);
      g.save(); rrPath(g, 0.6, 0.6, 22.8, 22.8, 4.8); g.clip();
      // блик сверху-слева
      ell(g, 7.4, 5.6, 4.4, 1.7, 'rgba(255,255,255,0.55)');
      // грани
      g.strokeStyle = 'rgba(40,70,100,0.55)'; g.lineWidth = 0.6; g.beginPath();
      g.moveTo(12.2, 4.4); g.lineTo(12.8, 12.0); g.lineTo(19.6, 13.4); g.stroke();
      g.beginPath(); g.moveTo(5.0, 13.2); g.lineTo(12.8, 12.0); g.stroke();
      g.fillStyle = 'rgba(40,70,100,0.22)'; g.fillRect(0, 20.4, 24, 4);
      g.restore();
      // мелкие сколы
      ell(g, 7.6, 17.6, 1.1, 0.7, 'rgba(255,255,255,0.4)');
    });
  }

  function ladderTile() {
    return tile(function (g) {
      var i, y;
      for (i = 0; i < 4; i++) {
        y = 2.0 + i * 6.0;
        rrPath(g, 5.0, y, 14.0, 2.9, 1.3);
        g.fillStyle = lin(g, 0, y, 0, y + 2.9, [[0, C.woodHi], [0.5, C.wood], [1, C.woodDk]]);
        g.fill(); fs(g, null, C.woodOut, 0.6);
        ell(g, 8.0, y + 1.2, 0.9, 0.35, 'rgba(255,240,200,0.6)');
      }
      [2.4, 18.7].forEach(function (x) {
        rrPath(g, x, -0.4, 2.9, 24.8, 1.3);
        g.fillStyle = lin(g, x, 0, x + 2.9, 0, [[0, C.woodHi], [0.5, C.wood], [1, C.woodDk]]);
        g.fill(); fs(g, null, C.woodOut, 0.6);
        for (var k = 0; k < 4; k++) ell(g, x + 1.45, 3.4 + k * 6.0, 0.35, 0.35, 'rgba(90,52,16,0.8)');
      });
    });
  }

  function vineTile() {
    return tile(function (g) {
      function wave(lw, col) {
        g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
        g.moveTo(-0.6, 12.0);
        g.bezierCurveTo(4, 9.0, 8, 15.0, 12, 12.0);
        g.bezierCurveTo(16, 9.0, 20, 15.0, 24.6, 12.0);
        g.stroke();
      }
      wave(3.8, C.vineOut); wave(2.7, C.vine); wave(1.0, 'rgba(190,255,150,0.75)');
      function leaf(x, y, ang, sc) {
        g.save(); g.translate(x, y); g.rotate(ang); g.scale(sc || 1, sc || 1);
        g.beginPath(); g.ellipse(0, 0, 3.1, 1.55, 0, 0, Math.PI * 2);
        g.fillStyle = lin(g, -3, 0, 3, 0, [[0, C.vineHi], [1, C.vine]]);
        g.fill(); fs(g, null, C.vineOut, 0.5);
        g.strokeStyle = 'rgba(230,255,200,0.7)'; g.lineWidth = 0.4;
        g.beginPath(); g.moveTo(-2.2, 0); g.lineTo(1.6, 0); g.stroke();
        g.restore();
      }
      leaf(4.2, 8.2, -0.5); leaf(19.4, 8.4, 0.5); leaf(12.4, 15.6, 0.25, 0.9); leaf(15.6, 14.6, -0.2, 0.8);
      ell(g, 9.0, 13.6, 1.4, 1.4, '#ff7ab8', 'rgba(120,16,70,0.6)', 0.35);
      ell(g, 9.0, 13.6, 0.55, 0.55, '#fff2a0');
    });
  }

  function coinDraw(g, cx, cy, r) {
    ell(g, cx, cy, r, r, lin(g, cx - r, cy - r, cx + r, cy + r, [[0, C.coinHi], [0.5, C.coin], [1, C.coinDk]]), C.coinOut, Math.max(0.7, r * 0.12));
    ell(g, cx, cy, r * 0.74, r * 0.74, null, 'rgba(150,90,14,0.5)', r * 0.075);
    if (r > 5) {
      star(g, cx, cy, r * 0.46, r * 0.2, '#fff4a8', 'rgba(150,90,14,0.6)', r * 0.07);
      ell(g, cx - r * 0.44, cy - r * 0.46, r * 0.2, r * 0.12, 'rgba(255,255,255,0.92)');
    } else {
      ell(g, cx - r * 0.3, cy - r * 0.32, r * 0.3, r * 0.2, 'rgba(255,255,255,0.85)');
    }
  }
  function goldTile() {
    return tile(function (g) { coinDraw(g, 18.0, 16.4, 4.4); coinDraw(g, 9.6, 12.6, 8.0); });
  }

  function gemTile() {
    return tile(function (g) {
      g.beginPath(); g.moveTo(12, 2.0); g.lineTo(20.4, 9.6); g.lineTo(12, 22.2); g.lineTo(3.6, 9.6); g.closePath();
      g.fillStyle = lin(g, 0, 2, 0, 22, [[0, C.gemHi], [0.45, C.gem], [1, C.gemDk]]);
      g.fill(); fs(g, null, C.gemOut, 1.0);
      // грани
      g.beginPath(); g.moveTo(12, 2.0); g.lineTo(15.8, 9.6); g.lineTo(12, 22.2); g.lineTo(8.2, 9.6); g.closePath();
      g.fillStyle = 'rgba(255,255,255,0.30)'; g.fill();
      g.beginPath(); g.moveTo(3.6, 9.6); g.lineTo(20.4, 9.6); g.moveTo(12, 2.0); g.lineTo(12, 22.2);
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.45; g.stroke();
      // блики
      ell(g, 8.8, 7.4, 1.9, 1.0, 'rgba(255,255,255,0.95)');
      ell(g, 15.4, 15.4, 0.8, 0.6, 'rgba(255,255,255,0.7)');
      // искорка
      g.strokeStyle = '#ffffff'; g.lineWidth = 0.45;
      g.beginPath(); g.moveTo(5.4, 4.6); g.lineTo(5.4, 2.2); g.moveTo(4.2, 3.4); g.lineTo(6.6, 3.4); g.stroke();
    });
  }

  function keyTile() {
    return tile(function (g) {
      // кольцо
      g.beginPath(); g.arc(11.0, 7.8, 5.6, 0, Math.PI * 2); g.arc(11.0, 7.8, 2.5, 0, Math.PI * 2, true);
      g.fillStyle = lin(g, 5, 2, 17, 14, [[0, C.coinHi], [0.5, C.coin], [1, C.coinDk]]);
      g.fill('evenodd'); g.strokeStyle = C.coinOut; g.lineWidth = 0.9; g.stroke();
      ell(g, 8.4, 5.4, 1.1, 0.7, 'rgba(255,255,255,0.85)');
      // стержень
      rrPath(g, 9.7, 12.6, 3.4, 10.2, 1.4);
      g.fillStyle = lin(g, 9.7, 0, 13.1, 0, [[0, C.coinHi], [0.5, C.coin], [1, C.coinDk]]);
      g.fill(); fs(g, null, C.coinOut, 0.9);
      ell(g, 10.9, 15.0, 0.45, 3.4, 'rgba(255,255,255,0.6)');
      // зубцы
      rrPath(g, 12.6, 16.2, 5.4, 2.8, 1.1); g.fillStyle = C.coin; g.fill(); fs(g, null, C.coinOut, 0.9);
      rrPath(g, 12.6, 20.2, 4.4, 2.6, 1.1); g.fillStyle = C.coin; g.fill(); fs(g, null, C.coinOut, 0.9);
    });
  }

  function heartTile() {
    return tile(function (g) {
      g.beginPath();
      g.moveTo(12, 21.6);
      g.bezierCurveTo(2.2, 14.6, 2.4, 5.2, 8.4, 5.2);
      g.bezierCurveTo(10.4, 5.2, 11.7, 6.4, 12, 8.2);
      g.bezierCurveTo(12.3, 6.4, 13.6, 5.2, 15.6, 5.2);
      g.bezierCurveTo(21.6, 5.2, 21.8, 14.6, 12, 21.6);
      g.closePath();
      g.fillStyle = lin(g, 0, 4, 0, 22, [[0, C.heartHi], [0.45, C.heart], [1, C.heartDk]]);
      g.fill(); fs(g, null, C.heartOut, 1.0);
      g.save(); g.translate(8.4, 8.8); g.rotate(-0.5);
      ell(g, 0, 0, 2.1, 1.1, 'rgba(255,255,255,0.8)');
      g.restore();
      ell(g, 16.2, 15.6, 0.9, 0.6, 'rgba(255,255,255,0.35)');
    });
  }

  function chestTile() {
    return tile(function (g) {
      // корпус
      rrPath(g, 2.2, 9.0, 19.6, 13.4, 3.2);
      g.fillStyle = lin(g, 0, 9, 0, 23, [[0, C.woodHi], [0.4, C.wood], [1, C.woodDk]]);
      g.fill(); fs(g, null, C.woodOut, 1.0);
      // крышка
      rrPath(g, 2.2, 5.4, 19.6, 8.2, 4.0);
      g.fillStyle = lin(g, 0, 5, 0, 13, [[0, '#ffe0a8'], [0.5, C.woodHi], [1, C.wood]]);
      g.fill(); fs(g, null, C.woodOut, 1.0);
      // доски
      g.strokeStyle = 'rgba(90,52,16,0.45)'; g.lineWidth = 0.5;
      g.beginPath(); g.moveTo(3.0, 14.4); g.lineTo(21.0, 14.4); g.moveTo(3.0, 18.4); g.lineTo(21.0, 18.4); g.stroke();
      // золотые полосы
      rrPath(g, 10.0, 5.6, 4.0, 16.6, 1.4);
      g.fillStyle = lin(g, 10, 0, 14, 0, [[0, C.coinHi], [0.5, C.coin], [1, C.coinDk]]);
      g.fill(); fs(g, null, C.coinOut, 0.75);
      // замок
      ell(g, 12, 15.6, 2.2, 2.4, lin(g, 10, 13, 14, 18, [[0, C.coinHi], [1, C.coin]]), C.coinOut, 0.7);
      ell(g, 12, 16.0, 0.6, 0.8, C.coinOut);
      // заклёпки
      ell(g, 4.6, 16.4, 0.55, 0.55, C.coin); ell(g, 19.4, 16.4, 0.55, 0.55, C.coin);
    });
  }

  function exitTile(open) {
    return tile(function (g) {
      // рама
      rrPath(g, 1.2, 1.2, 21.6, 21.6, 5.4);
      g.fillStyle = lin(g, 0, 0, 24, 24, [[0, C.woodHi], [0.5, C.wood], [1, C.woodDk]]);
      g.fill(); fs(g, null, C.woodOut, 1.1);
      if (!open) {
        // дверь-арка
        g.beginPath(); g.moveTo(4.2, 21.4); g.lineTo(4.2, 10.4);
        g.quadraticCurveTo(4.2, 4.4, 12, 4.4); g.quadraticCurveTo(19.8, 4.4, 19.8, 10.4);
        g.lineTo(19.8, 21.4); g.closePath();
        g.fillStyle = lin(g, 4, 0, 20, 0, [[0, C.woodHi], [0.5, C.wood], [1, C.woodDk]]);
        g.fill(); fs(g, null, C.woodOut, 0.9);
        // доски и перекладина
        g.strokeStyle = 'rgba(90,52,16,0.5)'; g.lineWidth = 0.5;
        g.beginPath(); g.moveTo(9.6, 4.6); g.lineTo(9.6, 21.2); g.moveTo(14.4, 4.6); g.lineTo(14.4, 21.2);
        g.moveTo(4.4, 12.4); g.lineTo(19.6, 12.4); g.stroke();
        // замок
        g.beginPath(); g.arc(12, 16.0, 1.7, Math.PI, 0); g.strokeStyle = C.coinOut; g.lineWidth = 1.0; g.stroke();
        rrPath(g, 9.4, 15.8, 5.2, 4.6, 1.3);
        g.fillStyle = lin(g, 0, 15, 0, 20.4, [[0, C.coinHi], [0.5, C.coin], [1, C.coinDk]]);
        g.fill(); fs(g, null, C.coinOut, 0.8);
        ell(g, 12, 17.6, 0.65, 0.85, C.coinOut);
      } else {
        // светящийся проход
        rrPath(g, 3.6, 3.6, 16.8, 17.4, 4.2);
        g.fillStyle = rad(g, 12, 13, 1, 12, [[0, '#ffffff'], [0.42, '#fff2a0'], [1, '#ffc23a']]);
        g.fill(); fs(g, null, C.coinOut, 0.8);
        g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 0.7;
        g.beginPath(); g.moveTo(12, 5.6); g.lineTo(12, 8.4); g.moveTo(12, 17.6); g.lineTo(12, 19.6);
        g.moveTo(6.4, 12.6); g.lineTo(8.6, 12.6); g.moveTo(15.4, 12.6); g.lineTo(17.6, 12.6); g.stroke();
        star(g, 12, 12.4, 2.6, 1.1, '#ffffff');
        star(g, 7.6, 8.4, 1.2, 0.5, 'rgba(255,255,255,0.9)');
        star(g, 16.4, 16.4, 1.2, 0.5, 'rgba(255,255,255,0.9)');
      }
    });
  }

  function holeTile() {
    return tile(function (g) {
      // выкопанная яма
      g.beginPath(); g.ellipse(12, 15.0, 10.4, 7.6, 0, 0, Math.PI * 2);
      g.fillStyle = lin(g, 0, 8, 0, 23, [[0, C.earthDk], [0.5, '#2a1710'], [1, '#150c10']]);
      g.fill(); fs(g, null, C.earthOut, 1.0);
      g.beginPath(); g.ellipse(12, 16.2, 8.0, 5.2, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(10,6,12,0.85)'; g.fill();
      // ободок земли
      g.strokeStyle = C.earthHi; g.lineWidth = 0.8;
      g.beginPath(); g.ellipse(12, 14.6, 10.2, 7.2, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      // травинки по краям
      g.strokeStyle = C.grass; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(4.4, 8.6); g.lineTo(3.8, 6.8); g.moveTo(19.6, 8.6); g.lineTo(20.4, 6.8); g.stroke();
    });
  }

  function makeTiles() {
    return {
      bricks: {
        top: [earthTile(true, 0), earthTile(true, 1), earthTile(true, 2)],
        fill: [earthTile(false, 0), earthTile(false, 1), earthTile(false, 2)]
      },
      stone: stoneTile(),
      ladder: ladderTile(),
      rope: vineTile(),
      gold: goldTile(),
      gem: gemTile(),
      key: keyTile(),
      heart: heartTile(),
      chest: chestTile(),
      exitClosed: exitTile(false),
      exitOpen: exitTile(true),
      hole: holeTile()
    };
  }

  // ---------- герой: мультяшный шахтёр (обводка, градиенты, огромные перчатки) ----------
  function heroFrame(kind) {
    return tile(function (g) {
      var legL = 0, legR = 0, armLy = 0, armRy = 0, eye = 'open', bob = 0, pick = false;
      if (kind === 'walk1') { legL = -1.1; legR = 1.0; armLy = -0.8; armRy = 0.9; bob = -0.35; }
      else if (kind === 'walk2') { legL = 1.0; legR = -1.1; armLy = 0.9; armRy = -0.8; bob = -0.35; }
      else if (kind === 'climb1') { armLy = -5.6; armRy = 0; legL = -0.9; legR = 0.9; }
      else if (kind === 'climb2') { armLy = 0; armRy = -5.6; legL = 0.9; legR = -0.9; }
      else if (kind === 'fall') { armLy = -5.4; armRy = -5.4; legL = -1.3; legR = 1.3; eye = 'wide'; }
      else if (kind === 'swim') { armLy = -4.4; armRy = -4.4; eye = 'wide'; }
      else if (kind === 'dig') { armRy = -2.6; armLy = 1.0; pick = true; }
      else if (kind === 'dead') { eye = 'dead'; armLy = 2.6; armRy = 2.6; legL = 0.8; legR = 0.8; }

      g.save();
      g.translate(0, bob);

      // ── ноги и ботинки ──
      function boot(cx, cy, rot) {
        g.save(); g.translate(cx, cy); g.rotate(rot || 0);
        rrPath(g, -2.6, -1.8, 5.4, 3.6, 1.7);
        g.fillStyle = lin(g, 0, -2, 0, 2, [[0, C.bootHi], [0.5, C.boot], [1, C.bootOut]]);
        g.fill(); fs(g, null, C.bootOut, 0.85);
        ell(g, -1.0, -0.9, 1.3, 0.55, 'rgba(255,220,180,0.5)');
        g.restore();
      }
      function leg(cx, topY, botY, rot) {
        g.save();
        if (rot) { g.translate(cx, topY); g.rotate(rot); g.translate(-cx, -topY); }
        rrPath(g, cx - 1.8, topY, 3.6, botY - topY + 0.4, 1.4);
        g.fillStyle = lin(g, cx - 2, 0, cx + 2, 0, [[0, C.pants], [1, C.pantsDk]]);
        g.fill(); fs(g, null, C.pantsOut, 0.8);
        g.restore();
      }
      leg(8.6, 16.6, 19.6, legL * 0.16);
      leg(15.4, 16.6, 19.6, legR * 0.16);
      boot(8.6 + legL * 1.1, 21.1 - Math.abs(legL) * 0.5, legL * 0.05);
      boot(15.4 + legR * 1.1, 21.1 - Math.abs(legR) * 0.5, legR * 0.05);

      // ── туловище ──
      rrPath(g, 7.6, 12.0, 8.8, 6.6, 2.8);
      g.fillStyle = lin(g, 7, 12, 16, 19, [[0, C.tunicHi], [0.5, C.tunic], [1, C.tunicDk]]);
      g.fill(); fs(g, null, C.tunicOut, 0.9);
      // ремень
      g.save(); rrPath(g, 7.6, 12.0, 8.8, 6.6, 2.8); g.clip();
      g.fillStyle = 'rgba(90,50,6,0.55)'; g.fillRect(7.2, 16.8, 9.6, 1.1);
      ell(g, 12, 17.35, 0.8, 0.8, C.coin, C.coinOut, 0.35);
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(8.2, 13.0, 1.2, 3.4);
      g.restore();

      // ── руки + перчатки ──
      function arm(sx, sy, gx, gy) {
        g.strokeStyle = C.skinOut; g.lineWidth = 2.5; g.beginPath(); g.moveTo(sx, sy); g.lineTo(gx, gy); g.stroke();
        g.strokeStyle = C.skin; g.lineWidth = 1.6; g.beginPath(); g.moveTo(sx, sy); g.lineTo(gx, gy); g.stroke();
      }
      function glove(gx, gy) {
        rrPath(g, gx - 2.15, gy - 2.15, 4.3, 4.3, 1.5);
        g.fillStyle = lin(g, gx - 2, gy - 2, gx + 2, gy + 2, [[0, '#ffffff'], [0.6, C.glove], [1, C.gloveSh]]);
        g.fill(); fs(g, null, C.gloveOut, 0.95);
        g.strokeStyle = 'rgba(56,66,90,0.5)'; g.lineWidth = 0.45;
        g.beginPath(); g.moveTo(gx - 1.4, gy + 1.1); g.lineTo(gx + 1.1, gy + 1.2); g.stroke();
        ell(g, gx - 0.5, gy - 1.0, 0.8, 0.45, 'rgba(255,255,255,0.9)');
      }
      arm(7.8, 14.6, 4.0, 16.4 + armLy); arm(16.2, 14.6, 20.0, 16.4 + armRy);
      glove(3.3, 16.6 + armLy); glove(20.7, 16.6 + armRy);

      // ── голова ──
      g.save(); g.translate(0, -0.9);
      ell(g, 4.9, 9.4, 1.4, 1.7, C.skinDk, C.skinOut, 0.8);   // левое ухо
      ell(g, 19.1, 9.4, 1.4, 1.7, C.skinDk, C.skinOut, 0.8);  // правое ухо
      ell(g, 12, 8.4, 6.6, 6.1, lin(g, 0, 2, 0, 15, [[0, C.skinHi], [0.6, C.skin], [1, C.skinDk]]), C.skinOut, 0.95);
      // румянец
      ell(g, 7.6, 11.0, 1.4, 0.95, 'rgba(255,120,100,0.45)');
      ell(g, 16.4, 11.0, 1.4, 0.95, 'rgba(255,120,100,0.45)');
      // глаза
      function eyePair(wrx, wry, prx, pry, dy) {
        ell(g, 9.5, 8.2 + (dy || 0), wrx, wry, '#ffffff', C.skinOut, 0.6);
        ell(g, 14.5, 8.2 + (dy || 0), wrx, wry, '#ffffff', C.skinOut, 0.6);
        ell(g, 10.4, 8.5 + (dy || 0), prx, pry, C.dark);
        ell(g, 15.4, 8.5 + (dy || 0), prx, pry, C.dark);
        ell(g, 10.0, 7.9 + (dy || 0), 0.42, 0.42, '#ffffff');
        ell(g, 15.0, 7.9 + (dy || 0), 0.42, 0.42, '#ffffff');
      }
      if (eye === 'open') {
        g.strokeStyle = C.skinOut; g.lineWidth = 0.45;
        g.beginPath(); g.moveTo(7.8, 5.4); g.quadraticCurveTo(9.4, 4.6, 11.2, 5.2);
        g.moveTo(13.0, 5.2); g.quadraticCurveTo(14.6, 4.6, 16.2, 5.4); g.stroke();
        eyePair(1.85, 2.3, 1.0, 1.45);
      } else if (eye === 'wide') {
        eyePair(2.1, 2.7, 0.85, 1.25, -0.2);
      } else {
        g.strokeStyle = C.dark; g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(8.0, 7.2); g.lineTo(10.4, 9.4); g.moveTo(10.4, 7.2); g.lineTo(8.0, 9.4);
        g.moveTo(13.6, 7.2); g.lineTo(16.0, 9.4); g.moveTo(16.0, 7.2); g.lineTo(13.6, 9.4);
        g.stroke();
      }
      // рот
      if (eye === 'wide') {
        ell(g, 12, 11.4, 1.5, 1.3, '#7a2a1a', '#5a1a10', 0.4);
      } else if (eye === 'dead') {
        g.strokeStyle = '#5a1a10'; g.lineWidth = 0.6;
        g.beginPath(); g.moveTo(10.6, 11.2); g.quadraticCurveTo(12, 10.2, 13.4, 11.2); g.stroke();
      } else {
        g.strokeStyle = '#7a2a1a'; g.lineWidth = 0.65;
        g.beginPath(); g.moveTo(10.2, 10.6); g.quadraticCurveTo(12, 12.4, 13.8, 10.6); g.stroke();
      }

      // ── кепка ──
      g.save();
      if (eye === 'dead') { g.translate(12, 7); g.rotate(0.22); g.translate(-12, -7); }
      g.beginPath();
      g.moveTo(5.2, 7.6);
      g.quadraticCurveTo(5.0, 1.2, 12, 1.2);
      g.quadraticCurveTo(19.0, 1.2, 18.8, 7.6);
      g.quadraticCurveTo(12, 8.6, 5.2, 7.6);
      g.closePath();
      g.fillStyle = lin(g, 0, 1, 0, 8, [[0, C.capHi], [0.55, C.cap], [1, C.capDk]]);
      g.fill(); fs(g, null, C.capOut, 0.9);
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(7.4, 4.4); g.quadraticCurveTo(9.4, 2.2, 12.2, 2.0); g.stroke();
      // козырёк
      g.save(); g.translate(18.4, 7.0); g.rotate(0.14);
      ell(g, 1.6, 0, 3.4, 1.25, lin(g, -1, 0, 4, 0, [[0, C.cap], [1, C.capDk]]), C.capOut, 0.8);
      g.restore();
      // звёздочка
      star(g, 11.6, 4.2, 1.85, 0.82, '#ffe36a', 'rgba(120,70,0,0.55)', 0.3);
      g.restore();
      g.restore();

      // ── кирка ──
      if (pick) {
        g.strokeStyle = C.woodOut; g.lineWidth = 1.8; g.beginPath(); g.moveTo(18.0, 15.4); g.lineTo(21.4, 5.8); g.stroke();
        g.strokeStyle = C.wood; g.lineWidth = 0.9; g.beginPath(); g.moveTo(18.0, 15.4); g.lineTo(21.4, 5.8); g.stroke();
        g.strokeStyle = C.stoneOut; g.lineWidth = 2.2; g.lineCap = 'round';
        g.beginPath(); g.moveTo(16.8, 6.2); g.quadraticCurveTo(20.4, 3.2, 23.2, 6.6); g.stroke();
        g.strokeStyle = C.stoneHi; g.lineWidth = 0.9;
        g.beginPath(); g.moveTo(17.4, 5.8); g.quadraticCurveTo(20.4, 3.8, 22.6, 6.2); g.stroke();
      }
      g.restore();
    });
  }

  // ---------- враг: круглый рогатый монстрик ----------
  function foeFrame(kind) {
    return tile(function (g) {
      var fl = 0, fr = 0, eye = 'open', sc = 1, armUp = 0, tilt = 0;
      if (kind === 'walk1') { fl = -1.0; fr = 1.0; tilt = 0.04; }
      else if (kind === 'walk2') { fl = 1.0; fr = -1.0; tilt = -0.04; }
      else if (kind === 'climb1') { armUp = -1; fl = -0.7; fr = 0.7; }
      else if (kind === 'climb2') { armUp = 1; fl = 0.7; fr = -0.7; }
      else if (kind === 'fall') { eye = 'wide'; fl = -1.2; fr = 1.2; }
      else if (kind === 'idle') { sc = 1.02; }

      // лапы
      function foot(cx, dy, rot) {
        g.save(); g.translate(cx, 21.2 + dy); g.rotate(rot || 0);
        ell(g, 0, 0, 2.9, 1.8, lin(g, 0, -2, 0, 2, [[0, C.foeDk], [1, C.foeOut]]), C.foeOut, 0.8);
        g.restore();
      }
      foot(8.4 + fl * 1.2, -Math.abs(fl) * 0.4);
      foot(15.6 + fr * 1.2, -Math.abs(fr) * 0.4);

      g.save();
      g.translate(12, 14.0); g.rotate(tilt); g.scale(sc, sc); g.translate(-12, -14.0);

      // руки-отростки
      if (armUp) {
        var ax = armUp < 0 ? 4.2 : 19.8;
        ell(g, ax, 8.6, 2.0, 2.6, C.foe, C.foeOut, 0.8);
        ell(g, ax - 0.4, 8.2, 0.8, 1.0, C.foeHi);
      }
      // рожки
      g.beginPath(); g.moveTo(6.0, 6.6); g.quadraticCurveTo(5.4, 3.0, 8.0, 3.4); g.quadraticCurveTo(8.2, 5.2, 9.2, 6.6); g.closePath();
      g.fillStyle = lin(g, 5, 3, 9, 7, [[0, C.foeHi], [1, C.foeDk]]); g.fill(); fs(g, null, C.foeOut, 0.8);
      g.beginPath(); g.moveTo(18.0, 6.6); g.quadraticCurveTo(18.6, 3.0, 16.0, 3.4); g.quadraticCurveTo(15.8, 5.2, 14.8, 6.6); g.closePath();
      g.fillStyle = lin(g, 15, 3, 19, 7, [[0, C.foeHi], [1, C.foeDk]]); g.fill(); fs(g, null, C.foeOut, 0.8);

      // тело
      ell(g, 12, 14.2, 8.8, 7.5, lin(g, 4, 6, 20, 22, [[0, C.foeHi], [0.5, C.foe], [1, C.foeDk]]), C.foeOut, 1.05);
      ell(g, 8.2, 11.0, 3.2, 1.8, 'rgba(255,255,255,0.32)');

      // глаза
      var erx = eye === 'wide' ? 2.6 : 2.4, ery = eye === 'wide' ? 3.1 : 2.8;
      ell(g, 9.0, 12.0, erx, ery, '#ffffff', C.foeOut, 0.7);
      ell(g, 15.0, 12.0, erx, ery, '#ffffff', C.foeOut, 0.7);
      ell(g, 9.9, 12.4, 1.15, 1.55, C.dark); ell(g, 15.9, 12.4, 1.15, 1.55, C.dark);
      ell(g, 9.4, 11.6, 0.45, 0.45, '#ffffff'); ell(g, 15.4, 11.6, 0.45, 0.45, '#ffffff');

      // пасть
      g.beginPath(); g.moveTo(8.0, 16.2); g.quadraticCurveTo(12, 20.4, 16.0, 16.2); g.closePath();
      g.fillStyle = '#3a0f1e'; g.fill(); fs(g, null, C.foeOut, 0.7);
      g.beginPath(); g.moveTo(9.2, 16.4); g.lineTo(10.4, 18.2); g.lineTo(11.2, 16.5); g.closePath();
      g.moveTo(14.8, 16.4); g.lineTo(13.6, 18.2); g.lineTo(12.8, 16.5); g.closePath();
      g.fillStyle = C.tooth; g.fill();
      ell(g, 12, 19.0, 1.7, 0.85, C.tongue);
      g.restore();
    });
  }

  function flipX(src) {
    var cv = mk(RS, RS), g = cv.getContext('2d');
    g.translate(RS, 0); g.scale(-1, 1); g.drawImage(src, 0, 0);
    return cv;
  }
  function frames(builder) {
    var kinds = ['idle', 'walk1', 'walk2', 'climb1', 'climb2', 'dig', 'fall', 'swim', 'dead'];
    var Rr = {}, L = {};
    for (var i = 0; i < kinds.length; i++) {
      var cv = builder(kinds[i]);
      Rr[kinds[i]] = cv;
      L[kinds[i]] = flipX(cv);
    }
    return { R: Rr, L: L };
  }
  function makeSprites() {
    return {
      player: frames(function (k) { return heroFrame(k); }),
      enemy: frames(function (k) { return (k === 'dig' || k === 'swim' || k === 'dead') ? foeFrame('idle') : foeFrame(k); })
    };
  }

  // ---------- фоны: 5 тем, плавные формы, 2 слоя параллакса ----------
  var THEMES = [
    { // 0 — Изумрудный лес
      sky: ['#3fa8e8', '#8fd8ff', '#e2f7ff'], sun: '#fff6a8', sunGlow: 'rgba(255,246,168,0.5)', sunR: 26, sunX: 0.82, sunY: 0.14,
      cloud: '#ffffff', cloudSh: '#cfe8fa',
      farTop: '#a8e8a0', farBot: '#6cc87a', farTree: '#8fd88c', farTreeHi: '#b8f0a8',
      midTop: '#63cc54', midBot: '#2f8a3a', trunk: '#7a5426', trunkHi: '#a87a3e', trunkDk: '#4a2e12', leaf: '#3aa444', leafHi: '#74d05a',
      kind: 'forest'
    },
    { // 1 — Закат
      sky: ['#ff8a5a', '#ffc46a', '#ffeab4'], sun: '#fff2b8', sunGlow: 'rgba(255,236,170,0.6)', sunR: 34, sunX: 0.2, sunY: 0.5,
      cloud: '#ffe6d0', cloudSh: '#ffb898',
      farTop: '#e88a90', farBot: '#b85a70', farTree: '#d07480', farTreeHi: '#f0a0a0',
      midTop: '#b05a78', midBot: '#6a2c4c', trunk: '#5a3040', trunkHi: '#8a5060', trunkDk: '#33182a', leaf: '#7a3560', leafHi: '#b05a80',
      kind: 'forest'
    },
    { // 2 — Кристальный грот
      sky: ['#1d2f6e', '#2f5aa8', '#4f8ac8'], sun: '#c8f4ff', sunGlow: 'rgba(140,220,255,0.4)', sunR: 22, sunX: 0.5, sunY: 0.08,
      farTop: '#4a70b0', farBot: '#26407a', farTree: '#3f60a2', farTreeHi: '#6f96d8',
      midTop: '#3a5690', midBot: '#16224a', trunk: '#1a2748', trunkHi: '#2c3f6e', trunkDk: '#0c1428', leaf: '#3a86c8', leafHi: '#7ad4ff',
      crystal: '#5ad0ff', crystalHi: '#d0f8ff', crystalDk: '#2a7ab8', crystalOut: '#0e2c50',
      kind: 'crystal'
    },
    { // 3 — Карамельная страна
      sky: ['#ff8ec8', '#ffbce0', '#ffe8f6'], sun: '#fff2fb', sunGlow: 'rgba(255,240,250,0.55)', sunR: 24, sunX: 0.7, sunY: 0.14,
      cloud: '#ffffff', cloudSh: '#ffd0ec',
      farTop: '#ffb4dc', farBot: '#ff86c4', farTree: '#ff9ad0', farTreeHi: '#ffd0ec',
      midTop: '#ff8cc4', midBot: '#d04e94', trunk: '#fff4fa', trunkHi: '#ffffff', trunkDk: '#ffc8e4', leaf: '#ff5fa8', leafHi: '#ffa8d2',
      candy: '#ff5fa8', candyHi: '#ffb8dc', candyAlt: '#7fe0ff', candyAltHi: '#d8f8ff', candyOut: '#8a1a54',
      kind: 'candy'
    },
    { // 4 — Звёздная ночь
      sky: ['#0d1236', '#1b2158', '#33307c'], sun: '#fff8d0', sunGlow: 'rgba(200,210,255,0.35)', sunR: 22, sunX: 0.78, sunY: 0.14,
      stars: true,
      farTop: '#3a4480', farBot: '#1c2250', farTree: '#2a3270', farTreeHi: '#4654a0',
      midTop: '#2a3270', midBot: '#101436', trunk: '#0f1230', trunkHi: '#232a5e', trunkDk: '#070a1c', leaf: '#2f3a86', leafHi: '#5468b8',
      kind: 'night'
    }
  ];

  function bgCanvas(fn) {
    var cv = mk(W * BS, H * BS), g = cv.getContext('2d');
    g.scale(BS, BS);
    g.lineJoin = 'round'; g.lineCap = 'round';
    fn(g);
    return cv;
  }

  function cloudDraw(g, x, y, s, col, sh) {
    g.fillStyle = sh;
    ell(g, x, y + 4.5 * s, 24 * s, 9 * s, sh);
    ell(g, x - 15 * s, y + 4.5 * s, 14 * s, 7.5 * s, sh);
    ell(g, x + 15 * s, y + 4.5 * s, 14 * s, 7.5 * s, sh);
    ell(g, x, y, 21 * s, 12 * s, col);
    ell(g, x - 15 * s, y + 3 * s, 13 * s, 9 * s, col);
    ell(g, x + 15 * s, y + 3 * s, 13 * s, 9 * s, col);
    ell(g, x + 2 * s, y - 8 * s, 13 * s, 10 * s, col);
    ell(g, x - 5 * s, y - 5 * s, 7 * s, 3.5 * s, 'rgba(255,255,255,0.7)');
  }

  function skyLayer(th) {
    return bgCanvas(function (g) {
      var i;
      var gr = g.createLinearGradient(0, 0, 0, H);
      for (i = 0; i < th.sky.length; i++) gr.addColorStop(i / (th.sky.length - 1), th.sky[i]);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      if (th.stars) {
        var r = rnd(11);
        for (i = 0; i < 80; i++) ell(g, r() * W, r() * H * 0.7, 1.1 + r() * 1.2, 1.1 + r() * 1.2, 'rgba(255,255,255,' + (0.4 + r() * 0.6) + ')');
        for (i = 0; i < 7; i++) star(g, r() * W, r() * H * 0.5, 4.2, 1.6, '#ffffff');
      }
      var sx = th.sunX * W, sy = th.sunY * H;
      var rg = g.createRadialGradient(sx, sy, th.sunR * 0.4, sx, sy, th.sunR * 5.2);
      rg.addColorStop(0, th.sunGlow); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(sx - th.sunR * 5.4, sy - th.sunR * 5.4, th.sunR * 10.8, th.sunR * 10.8);
      if (th.kind === 'night') {
        g.beginPath(); g.arc(sx, sy, th.sunR, 0, Math.PI * 2);
        g.arc(sx + 11, sy - 6, th.sunR - 2, 0, Math.PI * 2, true);
        g.fillStyle = th.sun; g.fill('evenodd');
      } else {
        ell(g, sx, sy, th.sunR, th.sunR, th.sun);
        ell(g, sx - th.sunR * 0.3, sy - th.sunR * 0.32, th.sunR * 0.36, th.sunR * 0.24, 'rgba(255,255,255,0.6)');
      }
      if (th.cloud) {
        var rc = rnd(29);
        for (i = 0; i < 6; i++) {
          var cx = rc() * W, cy = 56 + rc() * 130, sc = 0.6 + rc() * 0.7;
          cloudDraw(g, cx, cy, sc, th.cloud, th.cloudSh);
          cloudDraw(g, cx - W, cy, sc, th.cloud, th.cloudSh);
          cloudDraw(g, cx + W, cy, sc, th.cloud, th.cloudSh);
        }
      }
    });
  }

  function hills(g, baseY, amp, f1, f2, ph, cTop, cBot) {
    g.beginPath(); g.moveTo(0, H);
    for (var x = 0; x <= W; x += 2) {
      var y = baseY - Math.sin(x / W * Math.PI * 2 * f1 + ph) * amp - Math.sin(x / W * Math.PI * 2 * f2) * amp * 0.4;
      g.lineTo(x, y);
    }
    g.lineTo(W, H); g.closePath();
    g.fillStyle = lin(g, 0, baseY - amp * 1.5, 0, H, [[0, cTop], [1, cBot]]);
    g.fill();
  }

  function farLayer(th) {
    return bgCanvas(function (g) {
      var r = rnd(53), i, x;
      hills(g, H * 0.70, 30, 2, 1, 0.4, th.farTop, th.farBot);
      for (i = 0; i < 8; i++) {
        x = (i + 0.2 + r() * 0.5) * W / 8;
        for (var k = 0; k < 2; k++) {
          var xx = x + (k ? W : 0), yy = H * 0.70 - 26 - r() * 22;
          if (th.kind === 'crystal') {
            g.beginPath(); g.moveTo(xx, yy - 46); g.lineTo(xx + 15, yy - 8); g.lineTo(xx, yy + 16); g.lineTo(xx - 15, yy - 8); g.closePath();
            g.fillStyle = lin(g, xx - 15, 0, xx + 15, 0, [[0, th.farTreeHi], [1, th.farTree]]); g.fill();
          } else if (th.kind === 'candy') {
            ell(g, xx, yy, 17, 17, th.farTree, null); ell(g, xx - 5, yy - 5, 8, 5, th.farTreeHi);
          } else {
            ell(g, xx, yy, 20, 18, th.farTree); ell(g, xx - 15, yy + 8, 13, 12, th.farTree); ell(g, xx + 15, yy + 8, 13, 12, th.farTree);
            ell(g, xx - 5, yy - 6, 9, 6, th.farTreeHi);
          }
        }
      }
    });
  }

  function midLayer(th) {
    return bgCanvas(function (g) {
      var r = rnd(97), i, x, k, xx;
      var ground = Math.round(H * 0.82);

      function fol(cx, cy, rr2) {
        ell(g, cx, cy, rr2, rr2 * 0.86, th.leaf);
        ell(g, cx - rr2 * 0.82, cy + rr2 * 0.48, rr2 * 0.72, rr2 * 0.62, th.leaf);
        ell(g, cx + rr2 * 0.82, cy + rr2 * 0.48, rr2 * 0.72, rr2 * 0.62, th.leaf);
        ell(g, cx - rr2 * 0.22, cy - rr2 * 0.34, rr2 * 0.56, rr2 * 0.42, th.leafHi);
        ell(g, cx - rr2 * 0.36, cy - rr2 * 0.46, rr2 * 0.26, rr2 * 0.18, 'rgba(255,255,255,0.32)');
      }
      function tree(cx) {
        var h = 84 + r() * 46;
        g.beginPath(); g.moveTo(cx - 7, ground); g.quadraticCurveTo(cx - 5, ground - h * 0.55, cx - 6, ground - h);
        g.lineTo(cx + 6, ground - h); g.quadraticCurveTo(cx + 5, ground - h * 0.55, cx + 7, ground); g.closePath();
        g.fillStyle = lin(g, cx - 7, 0, cx + 7, 0, [[0, th.trunkHi], [0.45, th.trunk], [1, th.trunkDk]]); g.fill();
        fol(cx, ground - h - 16, 28); fol(cx - 27, ground - h + 4, 19); fol(cx + 27, ground - h + 2, 20);
      }
      function crystal(cx) {
        var h = 56 + r() * 46, w = 11 + r() * 6;
        g.beginPath(); g.moveTo(cx, ground - h); g.lineTo(cx + w, ground - h * 0.42); g.lineTo(cx + w * 0.6, ground); g.lineTo(cx - w * 0.6, ground); g.lineTo(cx - w, ground - h * 0.42); g.closePath();
        g.fillStyle = lin(g, cx - w, 0, cx + w, 0, [[0, th.crystalHi], [0.4, th.crystal], [1, th.crystalDk]]);
        g.fill(); fs(g, null, th.crystalOut, 1.6);
        g.beginPath(); g.moveTo(cx, ground - h + 8); g.lineTo(cx - w * 0.25, ground - h * 0.42); g.lineTo(cx - w * 0.1, ground - 4);
        g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.stroke();
      }
      function lolly(cx) {
        var h = 58 + r() * 34, alt = r() < 0.5, rad2 = 16 + r() * 6;
        g.strokeStyle = th.trunkDk; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, ground); g.lineTo(cx, ground - h); g.stroke();
        g.strokeStyle = th.trunk; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 0.5, ground); g.lineTo(cx - 0.5, ground - h); g.stroke();
        var cy2 = ground - h - rad2 + 6;
        ell(g, cx, cy2, rad2, rad2, alt ? th.candyAlt : th.candy, th.candyOut, 1.7);
        ell(g, cx - rad2 * 0.35, cy2 - rad2 * 0.35, rad2 * 0.34, rad2 * 0.24, alt ? th.candyAltHi : th.candyHi);
        g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2.4;
        g.beginPath(); g.arc(cx, cy2, rad2 * 0.6, 0.4, 2.5); g.stroke();
        g.beginPath(); g.arc(cx, cy2, rad2 * 0.3, 3.4, 5.6); g.stroke();
      }
      function pine(cx) {
        var h = 84 + r() * 46;
        for (var j = 0; j < 4; j++) {
          var top = ground - h + j * h * 0.22, half = 10 + j * 9;
          g.beginPath(); g.moveTo(cx, top); g.lineTo(cx + half, top + h * 0.34); g.lineTo(cx - half, top + h * 0.34); g.closePath();
          g.fillStyle = lin(g, cx - half, 0, cx + half, 0, [[0, th.leafHi], [0.5, th.leaf], [1, th.trunk]]); g.fill();
        }
      }

      var n = 5;
      for (i = 0; i < n; i++) {
        x = (i + 0.25 + r() * 0.45) * W / n;
        for (k = 0; k < 2; k++) {
          xx = x + (k ? W : 0);
          if (th.kind === 'forest') tree(xx);
          else if (th.kind === 'night') pine(xx);
          else if (th.kind === 'crystal') crystal(xx);
          else if (th.kind === 'candy') lolly(xx);
        }
      }
      // трава по низу
      for (i = 0; i < 40; i++) {
        xx = r() * W;
        var gh = 8 + r() * 9;
        ell(g, xx, ground - gh * 0.25, 3.2, gh * 0.5, th.leafHi);
        ell(g, xx + 3.4, ground - gh * 0.1, 2.6, gh * 0.4, th.leaf);
      }
      // земля
      g.fillStyle = lin(g, 0, ground, 0, H, [[0, th.midTop], [1, th.midBot]]);
      g.fillRect(0, ground, W, H - ground);
      g.strokeStyle = th.leafHi; g.lineWidth = 2; g.beginPath(); g.moveTo(0, ground + 1); g.lineTo(W, ground + 1); g.stroke();
    });
  }

  function makeBackground(levelIndex) {
    var ti = Math.floor((levelIndex || 0) / 2) % THEMES.length;
    var th = THEMES[ti];
    return {
      sky: skyLayer(th),
      layers: [
        { cv: farLayer(th), speed: 0 },   // фон стоит на месте (по просьбе: не ходит)
        { cv: midLayer(th), speed: 0 }
      ],
      theme: ti
    };
  }

  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  root.LRArt = {
    COLS: COLS, ROWS: ROWS, S: S, W: W, H: H,
    K: S / 16, Q: 1,   // движок считает координаты клетками по 16 px, рисуем клетками по 24
    setScale: function () { /* масштаб держит main.js (Q) */ },
    rr: rr, rnd: rnd,
    makeTiles: makeTiles,
    makeSprites: makeSprites,
    makeBackground: makeBackground
  };
})(typeof window !== 'undefined' ? window : this);
