// tools/build-web.mjs — собирает статику игры в dist/ (её забирает Capacitor для Android/iOS).
// Запуск: node tools/build-web.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = path.join(ROOT, 'dist');
const ITEMS = ['index.html', 'style.css', 'manifest.webmanifest', 'sw.js', 'js', 'icons'];

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
for (const it of ITEMS) {
  const src = path.join(ROOT, it);
  if (!fs.existsSync(src)) { console.error('нет файла: ' + it); process.exit(1); }
  fs.cpSync(src, path.join(DIST, it), { recursive: true });
}
let n = 0, bytes = 0;
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else { n++; bytes += fs.statSync(p).size; }
  }
})(DIST);
console.log('dist готов: ' + n + ' файлов, ' + Math.round(bytes / 1024) + ' КБ');
