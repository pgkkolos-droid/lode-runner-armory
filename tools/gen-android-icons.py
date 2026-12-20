# tools/gen-android-icons.py — иконки и заставка для Android-обёртки (Capacitor).
# Рисует ту же картинку, что icons/icon-512.png: монета со звездой над земляным блоком.
# Запуск из корня проекта: python3 tools/gen-android-icons.py
from PIL import Image, ImageDraw
import math
import os

RES = 'android/app/src/main/res'
SKY_TOP, SKY_BOT = (88, 184, 238), (198, 236, 255)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(img, top, bot):
    d = ImageDraw.Draw(img)
    w, h = img.size
    for y in range(h):
        d.line([(0, y), (w, y)], fill=lerp(top, bot, y / h))
    return d


def coin(d, cx, cy, R):
    for i in range(10, 0, -1):
        t = i / 10
        d.ellipse([cx - R * t, cy - R * t, cx + R * t, cy + R * t],
                  fill=lerp((255, 240, 150), (232, 160, 26), 1 - t))
    d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=(163, 90, 0), width=max(2, int(R * 0.12)))
    R2 = R * 0.72
    d.ellipse([cx - R2, cy - R2, cx + R2, cy + R2], outline=(200, 130, 20), width=max(1, int(R * 0.07)))
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        rr = R * 0.46 if i % 2 == 0 else R * 0.20
        pts.append((cx + math.cos(ang) * rr, cy + math.sin(ang) * rr))
    d.polygon(pts, fill=(255, 252, 220))


def block(d, size, bx0, by0, bx1, by1):
    d.rounded_rectangle([bx0, by0, bx1, by1], radius=size * 0.06, fill=(176, 110, 42),
                        outline=(107, 61, 18), width=max(2, int(size * 0.025)))
    gh = (by1 - by0) * 0.24
    d.rounded_rectangle([bx0 + size * 0.012, by0 + size * 0.012, bx1 - size * 0.012, by0 + gh],
                        radius=size * 0.05, fill=(84, 194, 79))


def logo(size):
    """Сцена как в иконке PWA: небо, солнце, холм, блок, монета."""
    img = Image.new('RGB', (size, size), '#58b8ee')
    d = gradient(img, SKY_TOP, SKY_BOT)
    r = size * 0.16
    d.ellipse([size * 0.80 - r, size * 0.16 - r, size * 0.80 + r, size * 0.16 + r], fill=(255, 240, 170))
    d.ellipse([-size * 0.3, size * 0.62, size * 1.3, size * 1.5], fill=(76, 178, 92))
    block(d, size, size * 0.10, size * 0.66, size * 0.90, size * 1.02)
    coin(d, size * 0.5, size * 0.40, size * 0.24)
    return img


def foreground(size):
    """Передний план адаптивной иконки: прозрачный фон, рисунок в безопасной зоне (~62%)."""
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    block(d, size, size * 0.24, size * 0.56, size * 0.76, size * 0.80)
    coin(d, size * 0.5, size * 0.36, size * 0.165)
    return img


def rounded(img, size):
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=size * 0.22, fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(img.convert('RGBA'), (0, 0), mask)
    return out


def circle(img, size):
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size - 1, size - 1], fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(img.convert('RGBA'), (0, 0), mask)
    return out


def splash(w, h):
    img = Image.new('RGB', (w, h), '#58b8ee')
    d = gradient(img, SKY_TOP, SKY_BOT)
    d.ellipse([-w * 0.2, h * 0.70, w * 1.2, h * 1.6], fill=(76, 178, 92))
    s = min(w, h) * 0.62
    bx0 = w / 2 - s * 0.40
    bx1 = w / 2 + s * 0.40
    by0 = h / 2 + s * 0.02
    by1 = by0 + s * 0.30
    block(d, s, bx0, by0, bx1, by1)
    coin(d, w / 2, by0 - s * 0.28, s * 0.22)
    return img


DENSITIES = {'mdpi': 1.0, 'hdpi': 1.5, 'xhdpi': 2.0, 'xxhdpi': 3.0, 'xxxhdpi': 4.0}

for name, k in DENSITIES.items():
    folder = os.path.join(RES, 'mipmap-' + name)
    if not os.path.isdir(folder):
        continue
    base = int(48 * k)
    lg = logo(base)
    rounded(lg, base).save(os.path.join(folder, 'ic_launcher.png'))
    circle(lg, base).save(os.path.join(folder, 'ic_launcher_round.png'))
    foreground(int(108 * k)).save(os.path.join(folder, 'ic_launcher_foreground.png'))

SPLASH = {
    'drawable': [(480, 320)],
    'drawable-land-mdpi': [(480, 320)],
    'drawable-land-hdpi': [(800, 480)],
    'drawable-land-xhdpi': [(1280, 720)],
    'drawable-land-xxhdpi': [(1600, 960)],
    'drawable-land-xxxhdpi': [(1920, 1280)],
    'drawable-port-mdpi': [(320, 480)],
    'drawable-port-hdpi': [(480, 800)],
    'drawable-port-xhdpi': [(720, 1280)],
    'drawable-port-xxhdpi': [(960, 1600)],
    'drawable-port-xxxhdpi': [(1280, 1920)],
}
for folder, sizes in SPLASH.items():
    p = os.path.join(RES, folder, 'splash.png')
    if not os.path.exists(p):
        continue
    im = Image.open(p)
    w, h = im.size
    splash(w, h).save(p)

print('иконки и заставка Android обновлены')
