// tools/mechanics.js — проверка механик без браузера: кирка, отброс, кулдаун,
// сбор предметов, открытие люка, награды.
// Запуск: node tools/mechanics.js
'use strict';
const path = require('path');

global.window = global;
require(path.join(__dirname, '..', 'js', 'rules.js'));
global.LEVELS = require(path.join(__dirname, '..', 'js', 'levels.js'));
require(path.join(__dirname, '..', 'js', 'engine.js'));

const LR = global.LR, G = global.LRGame, T = LR.T, CELL = LR.CELL;
const IDLE = { left: false, right: false, up: false, down: false, digL: false, digR: false, use: false, dyn: false, laser: false };
const inp = (o) => Object.assign({}, IDLE, o || {});

let fails = 0;
function check(name, ok, extra) {
  console.log((ok ? '  ok   ' : '  FAIL ') + name + (extra ? '  — ' + extra : ''));
  if (!ok) fails++;
}

function putPlayer(c, r, dir) {
  const p = G.player;
  p.x = c * CELL; p.y = r * CELL; p.dir = dir || 1;
  p.state = 'idle'; p.vy = 0; p.invuln = 600; p.cd = 0; p.swing = 0;
}
function putEnemy(i, c, r) {
  const e = G.enemies[i];
  e.x = c * CELL; e.y = r * CELL; e.state = 'idle'; e.vy = 0;
  e.wake = 0; e.stunT = 0; e.path = null; e.tc = c; e.tr = r;
  return e;
}

// --- 1. кирка бьёт по движущемуся врагу ---
G.loadLevel(1);
G.inv.pickaxe = true;
G.enemies.length = 1;
{
  const e = putEnemy(0, 9, 13);
  e.state = 'walk'; e.tc = 8; e.x = 9 * CELL + 5;   // враг между клетками
  putPlayer(10, 13, -1);
  G.update(inp({ use: true }));
  check('кирка попала в движущегося врага', e.state === 'knock' || e.state === 'stunned', 'state=' + e.state);
  check('кулдаун кирки 90 кадров', G.player.cd === 90 && G.player.cd > 80, 'cd=' + G.player.cd);
  for (let i = 0; i < 40; i++) G.update(IDLE);
  check('врага отбросило на клетку назад', Math.abs(e.x - 8 * CELL) < 1, 'x=' + e.x);
  check('враг оглушён ~4 с', e.state === 'stunned' && e.stunT > 150, 'state=' + e.state + ' stun=' + e.stunT);
}

// --- 2. промах и повторное нажатие на кулдауне ---
G.loadLevel(1);
G.inv.pickaxe = true;
G.enemies.length = 1;
{
  const e = putEnemy(0, 4, 13);
  putPlayer(10, 13, -1);
  G.update(inp({ use: true }));
  check('далёкий враг не задет', e.stunT === 0 && e.state !== 'knock' && e.state !== 'stunned', 'state=' + e.state);
  check('замах всё равно показан', G.player.swing > 0);
  putEnemy(0, 9, 13);
  G.player.swing = 0;
  G.update(inp({ use: true }));
  check('на кулдауне второй удар не проходит', e.stunT === 0 && e.state !== 'knock' && G.player.swing === 0, 'state=' + e.state);
}

// --- 3. кирка нужна купленной ---
G.loadLevel(1);
G.inv.pickaxe = false;
G.enemies.length = 1;
{
  const e = putEnemy(0, 9, 13);
  putPlayer(10, 13, -1);
  G.update(inp({ use: true }));
  check('без кирки удара нет', e.stunT === 0 && e.state !== 'knock' && G.player.swing === 0);
}

// --- 4. сбор всего обязательного открывает люк ---
G.loadLevel(3);   // «Ключ»: 6 золота + ключ
{
  const total = G.needLeft();
  check('на уровне есть ключ', G.keyTotal === 1, 'keyTotal=' + G.keyTotal);
  const cells = G.collectibles();
  for (const cell of cells) {
    if (G.state !== 'play') break;
    putPlayer(cell.c, cell.r, 1);
    G.update(IDLE);
  }
  check('всё собрано', G.needLeft() === 0, 'needLeft=' + G.needLeft());
  check('люк открылся', G.exitOpen === true);
  check('было сообщение «ЛЮК ОТКРЫТ!»', !!G.banner || G.events.some(ev => ev.type === 'exit'));
  check('награда за уровень накоплена', G.levelCoins === 6 * 6 && G.levelPoints === 6 * 10 + 20, `coins=${G.levelCoins} pts=${G.levelPoints}`);
  putPlayer(G.exitCell.c, G.exitCell.r + 1, 1);        // на лестницу под люком
  for (let i = 0; i < 60 && G.state === 'play'; i++) G.update(inp({ up: true }));
  check('подъём в люк завершает уровень', G.state === 'clear', 'state=' + G.state);
  const sum = G.finishLevel();
  check('монеты и очки ушли в кошелёк', G.coins === 36 && sum.points === 130, `coins=${G.coins} pts=${sum.points}`);
}

// --- 5. сердце и сундук ---
G.loadLevel(9);   // «Сокровищница»: есть сердце (+1 жизнь), сундук на 5-м уровне
{
  const before = G.lives;
  const heart = G.collectibles().find(c => c.t === T.HEART);
  check('сердце на уровне есть', !!heart);
  putPlayer(heart.c, heart.r, 1);
  G.update(IDLE);
  check('сердце дало +1 жизнь', G.lives === before + 1, `lives ${before}→${G.lives}`);
  check('сердце не обязательно для люка', G.exitOpen === false);
}
G.loadLevel(4);   // «Замок»: сундук
{
  const chest = G.collectibles().find(c => c.t === T.CHEST);
  check('сундук на уровне есть', !!chest);
  putPlayer(chest.c, chest.r, 1);
  G.update(IDLE);
  check('сундук дал 30 монет', G.levelCoins === 30, 'levelCoins=' + G.levelCoins);
  check('сундук не открывает люк', G.exitOpen === false);
}

console.log(fails ? `\nПровалено проверок: ${fails}` : '\nВсе проверки механик пройдены.');
process.exit(fails ? 1 : 0);
