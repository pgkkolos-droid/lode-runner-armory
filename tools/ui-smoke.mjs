// tools/ui-smoke.mjs — дымовой тест интерфейса: переходы состояний, магазин, сеть, сохранения.
// Запуск:  node tools/ui-smoke.mjs            (сервер поднимется сам, если не запущен)
//          UI_BASE=http://127.0.0.1:8787 node tools/ui-smoke.mjs
// Нужен playwright-core (npm i -D playwright-core) и установленный Chrome/Chromium.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const ROOT = new URL('..', import.meta.url).pathname;
const BASE = process.env.UI_BASE || 'http://127.0.0.1:8787/';

function findChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const fixed = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  ];
  for (const p of fixed) if (existsSync(p)) return p;
  // Chromium из кэша Playwright
  const caches = [
    join(homedir(), 'Library/Caches/ms-playwright'),
    join(homedir(), '.cache/ms-playwright')
  ];
  for (const c of caches) {
    if (!existsSync(c)) continue;
    for (const d of readdirSync(c)) {
      if (!d.startsWith('chromium-')) continue;
      for (const rel of [
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-linux/chrome', 'chrome-linux64/chrome'
      ]) {
        const p = join(c, d, rel);
        if (existsSync(p)) return p;
      }
    }
  }
  return null;
}

async function ensureServer() {
  try {
    const r = await fetch(BASE + 'api/health');
    if (r.ok) return null;
  } catch (e) {}
  const child = spawn(process.execPath, [join(ROOT, 'server/relay.mjs')], { stdio: 'ignore' });
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 200));
    try { const r = await fetch(BASE + 'api/health'); if (r.ok) return child; } catch (e) {}
  }
  throw new Error('сервер не поднялся: ' + BASE);
}

const results = [];
function check(name, cond, extra) {
  results.push({ name, ok: !!cond, extra: extra === undefined ? '' : String(extra) });
  console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra !== undefined && !cond ? '  → ' + extra : ''));
}

const server = await ensureServer();
const exe = findChrome();
if (!exe) { console.error('Не найден Chrome/Chromium: задайте CHROME_PATH'); process.exit(2); }
const browser = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 960 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));

const fresh = `localStorage.setItem('lr_armory_v1', JSON.stringify({
  v: 1, coins: 100, stars: {}, best: {}, notes: [], upgrades: {}, ach: [],
  daily: { streak: 0, lastDone: '', doneCount: 0 }, lastLevel: 0, sound: false, ghosts: {}, chests: 0, hotseat: { p1: 0, p2: 0 }
}))`;
const phase = () => page.evaluate(() => window.__LR.phase);
const toPlay = async () => page.waitForFunction(() => window.__LR.phase === 'play', null, { timeout: 6000 });

try {
  // 1. титул и старт
  await page.goto(BASE); await page.waitForTimeout(300);
  await page.evaluate(fresh); await page.reload(); await page.waitForTimeout(400);
  check('титул: кнопка «Играть»', await page.locator('#overlay [data-action="play"]').count() === 1);
  await page.click('[data-action="play"]'); await toPlay();
  check('старт: фаза play', await phase() === 'play');

  // 2. пауза → «Заново» (P0: раньше игра замирала)
  await page.keyboard.press('KeyP'); await page.waitForTimeout(200);
  check('пауза: paused=true', await page.evaluate(() => window.__LR.paused === true));
  await page.click('[data-action="restart"]'); await toPlay();
  const t0 = await page.evaluate(() => LRGame.levelTime);
  await page.waitForTimeout(500);
  const b = await page.evaluate((t0) => ({ paused: window.__LR.paused, moves: LRGame.levelTime > t0 }), t0);
  check('после «Заново» игра идёт (paused=false, время растёт)', !b.paused && b.moves, JSON.stringify(b));

  // 3. ачивка «Без кирки» не залипает: копнул → в меню → новый забег → прошёл без копки
  await page.keyboard.press('KeyZ'); await page.waitForTimeout(250);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await page.click('[data-action="pause-title"]'); await page.waitForTimeout(250);
  await page.click('[data-action="play"]'); await toPlay();
  await page.evaluate(() => {
    const G = LRGame; G.exitOpen = true;
    const e = G.exitCell; G.player.x = e.c * LR.CELL; G.player.y = e.r * LR.CELL; G.player.state = 'idle';
  });
  await page.waitForFunction(() => window.__LR.phase === 'clear', null, { timeout: 4000 });
  check('уровень пройден: фаза clear', await phase() === 'clear');
  check('ачивка no_dig_1 выдана', await page.evaluate(() => window.__LR.save.ach.includes('no_dig_1')));

  // 4. кнопка «Дальше» → магазин с «На следующий уровень»
  await page.click('#overlay [data-action="clear-shop"]'); await page.waitForTimeout(250);
  const btns = await page.evaluate(() => [...document.querySelectorAll('#overlay .panel button')].map((x) => x.textContent));
  check('магазин после уровня: есть «На следующий уровень»', btns.some((t) => t.includes('На следующий уровень')), btns.join(' | '));

  // 5. золотая смена: монеты ×2 в движке
  const gold = await page.evaluate(() => { LRGame.startRun({ start: 0, coinMul: 2 }); LRGame.levelCoins = 10; return LRGame.finishLevel().coins; });
  check('золотая смена: 10 монет → 20', gold === 20, gold);

  // 6. монеты после смерти сохраняются
  await page.goto(BASE); await page.waitForTimeout(300);
  await page.evaluate(fresh); await page.reload(); await page.waitForTimeout(300);
  await page.click('[data-action="play"]'); await toPlay();
  await page.waitForTimeout(1400);   // переждать стартовую неуязвимость (invuln)
  await page.evaluate(() => {
    const G = LRGame; G.levelCoins = 100; G.player.invuln = 0;
    const e = G.enemies[0]; e.x = G.player.x; e.y = G.player.y; e.state = 'idle'; e.wake = 0;
  });
  await page.waitForTimeout(2200);
  const d = await page.evaluate(() => ({ g: window.__LR.coins, s: window.__LR.save.coins }));
  check('половина монет после смерти записана в сохранение', d.g === d.s && d.s >= 150, JSON.stringify(d));

  // 7. сеть: поле кода принимает любые буквы; комната и «соперник вошёл»
  await page.goto(BASE); await page.waitForTimeout(300);
  await page.click('[data-action="net"]'); await page.waitForTimeout(200);
  await page.click('#net-code'); await page.keyboard.type('PXDL');
  check('поле кода: ввод PXDL', await page.evaluate(() => document.getElementById('net-code').value) === 'PXDL');
  await page.click('[data-action="net-create"]'); await page.waitForTimeout(700);
  const code = await page.evaluate(() => (document.querySelector('#overlay .code-big') || {}).textContent || '');
  check('комната создана (код из 4 символов)', /^[A-Z0-9]{4}$/.test(code.trim()), code);
  if (/^[A-Z0-9]{4}$/.test(code.trim())) {
    await page.evaluate(async (code) => {
      await fetch(location.origin + '/api/room/' + code + '/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    }, code.trim());
    await page.waitForTimeout(2600);
    const j = await page.evaluate(() => (document.getElementById('net-joined') || {}).textContent || '');
    check('комната: показано «Соперник в комнате»', j.includes('Соперник в комнате'), j);
  }

  check('ошибок на странице нет', errs.length === 0, errs.join(' ; '));
} catch (e) {
  check('исключение сценария', false, String(e));
} finally {
  await browser.close();
  if (server) server.kill();
}

const failed = results.filter((r) => !r.ok);
console.log('\n' + (failed.length ? `ПРОВАЛЕНО: ${failed.length} из ${results.length}` : `Все ${results.length} проверок пройдены.`));
process.exit(failed.length ? 1 : 0);
