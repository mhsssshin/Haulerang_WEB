"""npm run covers: the three store covers as illustrated key art (docs/art_reference_cover.png family) plus the 1080x1620
still that opens the portrait video. Title only, no tagline, border or icons (docs.crazygames.com game-covers)."""
from pathlib import Path
import cv2
import numpy as np
import cutout as C
import layers as L
import props as P
from fur import mix, over, resize, rng, warp

TITLE = 'Haulerang'  # src/config.ts GAME_TITLE; the lettering itself is cut from the reference (checked by check_store.mjs)
OUT = Path(__file__).resolve().parents[2] / 'store_assets'


def clean(img, origin, region=None, kind='sky'):
    """drop background trapped inside a cut-out"""
    r, g, b = (img[:, :, i].astype(np.float32) for i in range(3))
    bad = (b > r + 14) & (b > 80) if kind == 'sky' else (g > r - 4) | (b > r + 4)
    if region is not None:
        m = np.zeros(img.shape[:2], np.uint8)
        cv2.fillPoly(m, [np.array(region, np.int32) - np.array(origin)], 255)
        bad &= m > 0
    bad = cv2.morphologyEx(bad.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    bad = cv2.dilate(bad, np.ones((5, 5), np.uint8)).astype(np.float32)
    img = img.astype(np.float32).copy()
    img[:, :, 3] *= 1 - cv2.GaussianBlur(bad, (0, 0), 0.8)
    return img


def hero():
    im, at = C.cut(C.HERO)
    im = clean(im, at, [(128, 640), (205, 680), (258, 690), (236, 716), (186, 754), (232, 778), (262, 766), (262, 800), (232, 838), (206, 790), (190, 735), (172, 680)], 'land')
    return clean(im, at, [(600, 730), (665, 728), (660, 770), (600, 785)])


def title():
    im, at = C.cut(C.TITLE)
    return clean(im, at)


def shadowed(c, img, x, y, blur=14, dy=12, a=0.45, col=(30, 24, 50)):
    s = np.dstack([np.full(img.shape[:2], col[0]), np.full(img.shape[:2], col[1]), np.full(img.shape[:2], col[2]), img[:, :, 3] * a]).astype(np.float32)
    s = cv2.copyMakeBorder(s, 40, 40, 40, 40, cv2.BORDER_CONSTANT, value=(*[float(v) for v in col], 0.0))
    s[:, :, 3] = cv2.GaussianBlur(s[:, :, 3], (0, 0), blur)
    over(c, s, int(x) - 40, int(y) - 40 + dy)
    over(c, img, int(x), int(y))


def lit(c, img, x, y, k=0.9):
    """a pickup with the reference's warm edge glow"""
    pad = 60
    g = cv2.copyMakeBorder(img[:, :, 3], pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=0)
    h = np.clip(cv2.GaussianBlur(g, (0, 0), 16) * 1.5, 0, 255) * k
    over(c, np.dstack([np.full(g.shape, 255), np.full(g.shape, 240), np.full(g.shape, 170), h]).astype(np.float32), int(x - img.shape[1] / 2) - pad, int(y - img.shape[0] / 2) - pad)
    over(c, img, int(x - img.shape[1] / 2), int(y - img.shape[0] / 2))


def bezier(p, n=220):
    t = np.linspace(0, 1, n)[:, None]
    p = np.float32(p)
    return (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t * t * p[2] + t ** 3 * p[3]


def swirl(c, path, seed, spread=46):
    """bundled light streaks along a path, added to the picture"""
    h, w = c.shape[:2]
    add = np.zeros((h, w, 3), np.float32)
    r = rng(seed)
    q = bezier(path)
    d = np.gradient(q, axis=0)
    nrm = np.stack([-d[:, 1], d[:, 0]], 1) / np.linalg.norm(d, axis=1, keepdims=True)
    t = np.linspace(0, 1, len(q))
    for _ in range(26):
        o = r.normal(0, 0.5) * spread
        line = q + nrm * (o * (0.35 + 0.9 * t) + np.sin(t * 5 + r.uniform(0, 6)) * 8)[:, None]
        a, b = sorted(r.uniform(0, 1, 2))
        a, b = a * 0.5, 0.5 + b * 0.5
        s = line[int(a * len(q)):int(b * len(q))]
        lay = np.zeros((h, w), np.float32)
        cv2.polylines(lay, [(s * 16).astype(np.int32)], False, 1.0, int(r.integers(1, 6)), cv2.LINE_AA, 4)
        add += lay[:, :, None] * np.float32((255, 226, 130)) * r.uniform(0.16, 0.5)
    soft = cv2.GaussianBlur(add, (0, 0), 11)
    for _ in range(90):
        i = r.integers(0, len(q))
        x, y = q[i] + nrm[i] * r.normal(0, spread * 0.9)
        cv2.circle(add, (int(x), int(y)), int(r.integers(1, 4)), (255, 250, 210), -1, cv2.LINE_AA)
    c[:, :, :3] = 255 - (255 - c[:, :, :3]) * (255 - np.clip(add * 0.8 + soft * 1.1, 0, 235)) / 255


def scene(w, h, S, horizon):
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    t = np.clip(Y / horizon, 0, 1)
    sky = mix(np.broadcast_to(np.float32((2, 92, 226)), (h, w, 3)), np.float32((112, 208, 255)), t ** 1.3)
    c = np.dstack([sky, np.full((h, w), 255, np.float32)]).astype(np.float32)
    for s, x, y, k in ((31, -0.16, 0.30, 1.35), (44, 0.60, 0.36, 1.05), (52, 0.32, 0.46, 0.8)):
        cl = resize(P.cumulus(s, 700, 420), w / 1080 * k)
        over(c, cl, int(x * w), int(y * horizon))
    g = np.hypot(X + w * 0.02, Y - horizon * 0.12) / (w * 0.75)  # sun, upper left
    c[:, :, :3] = 255 - (255 - c[:, :, :3]) * (1 - np.clip(1 - g, 0, 1)[:, :, None] ** 2 * np.float32((1.0, 0.86, 0.5)))
    k = w / 760
    for tile, top, dx in ((L.far(1, S), -250, 150), (L.mid(1, S), -120, 420)):
        over(c, resize(np.roll(tile, -dx, axis=1)[:, :762], k), 0, int(horizon + top * k))
    c[:, :, :3] = cv2.GaussianBlur(c[:, :, :3], (0, 0), 1.2 * k)
    # the hill Pip stands on, painted at full resolution
    u = np.arange(w) / w
    line = horizon + h * 0.075 + np.sin(u * 4.4 + 0.5) * h * 0.022 - u * h * 0.02
    L.meadow(c, 77, line, (186, 226, 62), (64, 146, 34), 26000, flowers=0, rim=(242, 250, 150))
    r = rng(78)
    for i in range(5200):  # tall blades, bigger towards the viewer
        q = (i / 5200) ** 0.8
        x = r.uniform(0, w)
        y = line[int(x)] + q * (h - line[int(x)]) + 8
        ln, a = (8 + 34 * q) * r.uniform(0.6, 1.2) * k / 1.42, -np.pi / 2 + r.normal(0, 0.35)
        m = np.clip(r.random() * (1.2 - 0.6 * q), 0, 1)
        col = [float(p + (z - p) * m) for p, z in zip((48, 122, 26), (204, 234, 84))] + [255.0]
        p = np.array([[x - 1 - 1.8 * q, y], [x + np.cos(a) * ln, y + np.sin(a) * ln], [x + 1 + 1.8 * q, y]]) * 16
        cv2.fillPoly(c, [p.astype(np.int32)], col, cv2.LINE_AA, 4)
    for _ in range(34):
        x, q = r.uniform(0, w), r.uniform(0.1, 1)
        y, z = line[int(x)] + q * (h - line[int(x)]), 2 + 5 * q
        f = [(255, 252, 244), (255, 216, 74), (255, 150, 170)][r.integers(0, 3)]
        for a in np.linspace(0, 6.28, 5, endpoint=False):
            cv2.circle(c, (int((x + np.cos(a) * z) * 16), int((y + np.sin(a) * z) * 16)), int(z * 11), (*[float(v) for v in f], 255.0), -1, cv2.LINE_AA, 4)
        cv2.circle(c, (int(x * 16), int(y * 16)), int(z * 9), (240, 160, 40, 255.0), -1, cv2.LINE_AA, 4)
    return c


def framed(w, h, S, horizon, place):
    c = scene(w, h, S, horizon)
    u = w / 1080
    apple = P.ref(C.APPLE)
    tl, tr = P.tree(5, apple), P.tree(9, apple)
    for im, x, y, k in ((tl, *place['treeL']), (tr, *place['treeR'])):
        s = resize(im, k * u)
        s = np.dstack([cv2.GaussianBlur(s[:, :, :3], (0, 0), 1.4 * u), cv2.GaussianBlur(s[:, :, 3], (0, 0), 1.4 * u)])
        over(c, s, int(x * u), int(y * u))
    swirl(c, [(x * u, y * u) for x, y in place['swirl']], 4, 52 * u)
    art = {'apple': apple, 'gem': P.ref(C.GEM), 'pear': P.pear(), 'melon': P.melon()}
    for n, x, y, px, rot in place['items']:
        im = art[n]
        im = resize(im, px * u / im.shape[1])
        if rot:
            p = int(im.shape[0] * 0.3)
            im = cv2.copyMakeBorder(im, p, p, p, p, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0)).astype(np.float32)
            im = warp(im, cv2.getRotationMatrix2D((im.shape[1] / 2, im.shape[0] / 2), rot, 1), (im.shape[1], im.shape[0]))
        lit(c, im, x * u, y * u)
    x, y, k, rot = place['blade']
    b = C.cut(C.BOOMERANG)[0].astype(np.float32)
    b = cv2.copyMakeBorder(b, 90, 90, 60, 60, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0)).astype(np.float32)
    b = resize(warp(b, cv2.getRotationMatrix2D((b.shape[1] / 2, b.shape[0] / 2), rot, 1), (b.shape[1], b.shape[0])), k * u)
    lit(c, b, x * u, y * u, 1.0)
    he = resize(hero(), place['hero'][2] * u)
    shadowed(c, he, place['hero'][0] * u, h - he.shape[0] + place['hero'][1] * u, 18 * u, 10, 0.4)
    ti = resize(title(), place['title'][2] * u)
    shadowed(c, ti, w / 2 - ti.shape[1] / 2 + place['title'][0] * u, place['title'][1] * u, 12 * u, int(16 * u), 0.5)
    return c


PORTRAIT = {
    'treeL': (-350, 330, 1.25), 'treeR': (770, 400, 1.15),
    'swirl': [(1010, 1330), (1180, 960), (900, 640), (560, 650)],
    'items': [('pear', 395, 640, 100, -8), ('apple', 872, 570, 140, 8), ('gem', 985, 720, 120, -6), ('melon', 905, 870, 236, 14), ('apple', 985, 1390, 200, -6), ('gem', 900, 1545, 130, 10)],
    'blade': (640, 660, 1.0, 14), 'hero': (-10, 0, 1.19), 'title': (0, 60, 1.13),
}
SQUARE = {
    'treeL': (-440, 40, 1.2), 'treeR': (810, 100, 1.1),
    'swirl': [(1040, 1000), (1140, 760), (980, 430), (700, 470)],
    'items': [('apple', 965, 480, 130, 8), ('gem', 1010, 640, 104, -6), ('apple', 985, 905, 190, -6), ('gem', 850, 1010, 110, 10)],
    'blade': (760, 520, 0.82, 10), 'hero': (-14, 0, 0.98), 'title': (0, 26, 1.12),
}


def write(name, img, size):
    rgb = np.clip(img[:, :, :3], 0, 255)
    if (rgb.shape[1], rgb.shape[0]) != size:
        rgb = cv2.resize(rgb.astype(np.float32), size, interpolation=cv2.INTER_AREA if size[0] < rgb.shape[1] else cv2.INTER_LANCZOS4)
        rgb = np.clip(rgb + (rgb - cv2.GaussianBlur(rgb, (0, 0), 1.0)) * 0.3, 0, 255)  # resizing softens; a 1:1 still needs none
    cv2.imwrite(str(OUT / name), rgb[:, :, ::-1].astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print(name, size)


if __name__ == '__main__':
    (OUT / 'src').mkdir(parents=True, exist_ok=True)
    S = L.sprites_for_layers(P.all_props())
    write('cover_landscape_1920x1080.png', C.REF.astype(np.float32), (1920, 1080))
    p = framed(1080, 1620, S, 1010, PORTRAIT)
    write('src/cover_portrait_1080x1620.png', p, (1080, 1620))
    write('cover_portrait_800x1200.png', p, (800, 1200))
    write('cover_square_800x800.png', framed(1080, 1080, S, 690, SQUARE), (800, 800))
