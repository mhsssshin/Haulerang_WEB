"""Near props, pickups and boomerangs. Light always comes from the upper left, with a warm rim, like the reference."""
import cv2
import numpy as np
import cutout as C
from fur import LIGHT, blank, dome, light, mask_of, mix, noise, normals, over, resize, rng, save, solid, warp


def bbox(img, pad=2):
    x, y, w, h = cv2.boundingRect((img[:, :, 3] > 3).astype(np.uint8))
    return img[max(0, y - pad):y + h + pad, max(0, x - pad):x + w + pad]


def ref(poly, **k):
    return C.cut(poly, **k)[0].astype(np.float32)


# ── plants ──
def leaf_sprite(c, x, y, L, ang, col, r):
    """one folded leaf: lit half, shaded half, pale midrib"""
    ca, sa = np.cos(ang), np.sin(ang)
    t = np.linspace(0, 1, 7)
    wd = np.sin(t ** 0.8 * np.pi) * L * 0.30
    pt = lambda u, v: (x + (u * L) * ca - v * sa, y + (u * L) * sa + v * ca)
    up = [pt(a, -b) for a, b in zip(t, wd)]
    dn = [pt(a, b) for a, b in zip(t, wd)]
    mid = [pt(a, 0) for a in t]
    f = lambda p: [(np.array(p) * 16).astype(np.int32)]
    a, b = np.clip(col * 1.16, 0, 255), col * 0.80
    if ca < 0:
        a, b = b, a
    rgba = lambda q: (*[float(v) for v in q], 255.0)
    cv2.fillPoly(c, f(up + mid[::-1]), rgba(a), cv2.LINE_AA, 4)
    cv2.fillPoly(c, f(dn + mid[::-1]), rgba(b), cv2.LINE_AA, 4)
    if L > 9:
        cv2.polylines(c, f(mid), False, rgba(np.clip(col * 1.3 + 14, 0, 255)), 1, cv2.LINE_AA, 4)


def canopy(w, h, blobs, seed, n, L, dark=(18, 62, 22), mid=(62, 132, 30), hi=(188, 214, 52), fruit=None, nf=0, fr=13):
    """leaves laid over a cluster of spheres, back to front, coloured by how each spot faces the sun"""
    r = rng(seed)
    z = np.full((h, w), -1e3, np.float32)
    nr = np.zeros((h, w, 3), np.float32)
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    for bx, by, br, bz in blobs:
        q = br * br - (X - bx) ** 2 - (Y - by) ** 2
        zz = np.sqrt(np.clip(q, 0, None)) + bz
        hit = (q > 0) & (zz > z)
        z[hit] = zz[hit]
        nr[hit] = np.dstack([(X - bx) / br, (Y - by) / br, np.sqrt(np.clip(q, 0, None)) / br])[hit]
    m = z > -1e3
    cx, cy = w / 2, np.mean([b[1] for b in blobs])
    R = max(w, h) / 2
    lit = np.clip(nr @ LIGHT, 0, 1) * 0.62 + np.clip(0.5 - (Y - cy) / (2 * R) - (X - cx) / (3.4 * R), 0, 1) * 0.5
    ao = cv2.GaussianBlur(z * m, (0, 0), 9)
    lit = lit + np.clip((z - ao) / 46, -0.32, 0.12)
    c = blank(w, h)
    core = cv2.erode(m.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    c[core] = (*dark, 255)
    ys, xs = np.nonzero(m)
    pick = r.integers(0, len(xs), n)
    pick = pick[np.argsort(z[ys[pick], xs[pick]] + r.random(n) * 34)]
    for k, i in enumerate(pick):
        x, y = xs[i], ys[i]
        s = np.clip(lit[y, x] + r.normal(0, 0.11), 0, 1.08)
        col = mix(np.float32(dark)[None, None], np.float32(mid)[None, None], np.float32([[min(1, s * 2)]]))
        col = mix(col, np.float32(hi)[None, None], np.float32([[np.clip(s * 2 - 0.95, 0, 1)]]))[0, 0]
        nx, ny = nr[y, x, 0], nr[y, x, 1]
        ang = np.arctan2(ny + 0.55, nx) + r.normal(0, 0.75)
        leaf_sprite(c, x, y, L * r.uniform(0.7, 1.25), ang, col, r)
    spots = []
    for _ in range(nf * 40):  # fruit: spread out, half tucked under a few last leaves
        i = r.integers(0, len(xs))
        x, y = int(xs[i]), int(ys[i])
        if len(spots) >= nf or not core[y, x] or any(np.hypot(x - a, y - b) < fr * 3.1 for a, b in spots):
            continue
        spots.append((x, y))
        s = float(np.clip(lit[y, x], 0.2, 1))
        f = resize(fruit, fr * r.uniform(2.0, 2.5) / fruit.shape[1])
        f[:, :, :3] = np.clip(f[:, :, :3] * (0.5 + 0.5 * s), 0, 255)
        over(c, f, int(x - f.shape[1] / 2), int(y - f.shape[0] / 2))
        for _ in range(4):
            col = mix(np.float32(mid)[None, None], np.float32(hi)[None, None], np.float32([[np.clip(s - 0.25 + r.normal(0, 0.1), 0, 1)]]))[0, 0]
            leaf_sprite(c, x + r.uniform(-1.2, 1.2) * fr, y - fr * r.uniform(0.5, 1.2), L * r.uniform(0.8, 1.1), r.uniform(0, 6.28), col, r)
    return c


def bark(w, h, seed):
    return noise(w, h, (9, 70), seed, 4) * 22


def tree(seed, fruit):
    W, H = 620, 700
    r = rng(seed)
    c = blank(W, H)
    lean = r.uniform(-14, 14)
    trunk = [(258, 694), (286, 600), (292 + lean, 500), (268 + lean, 400), (310 + lean, 380), (352 + lean, 400), (336 + lean, 500), (340, 600), (372, 694), (340, 680), (314, 694), (286, 682)]
    tex = bark(W, H, seed + 1)
    over(c, solid(mask_of(W, H, trunk), (128, 82, 46), 34, 0, tex, rim=0.5))
    for q in ([(300 + lean, 520), (230 + lean, 430), (170 + lean, 360), (186 + lean, 352), (252 + lean, 412), (320 + lean, 490)], [(316 + lean, 510), (390 + lean, 430), (452 + lean, 360), (440 + lean, 350), (372 + lean, 408), (306 + lean, 480)]):
        over(c, solid(mask_of(W, H, q), (112, 70, 40), 13, 0, tex))
    blobs = [(310, 230, 168, 0), (180, 290, 118, 18), (440, 286, 122, 12), (238, 160, 112, 26), (392, 166, 116, 18), (310, 320, 124, 46), (136, 226, 76, 10), (488, 216, 74, 4), (310, 104, 76, 16)]
    blobs = [(x + r.uniform(-16, 16), y + r.uniform(-14, 14), b * r.uniform(0.92, 1.08), z) for x, y, b, z in blobs]
    can = canopy(W, 500, blobs, seed + 2, 5200, 25, fruit=fruit, nf=17 if fruit is not None else 0, fr=20)
    # canopy shade on the trunk
    sh = np.clip(1 - (np.mgrid[0:H, 0:W][0] - 440) / 110, 0, 1)
    c[:, :, :3] *= 1 - 0.55 * sh[:, :, None]
    over(c, can)
    return bbox(c)


def bush(seed):
    W, H = 420, 240
    r = rng(seed)
    blobs = [(210, 130, 92, 10), (110, 160, 70, 14), (310, 158, 74, 8), (60, 190, 44, 0), (362, 192, 42, 0), (210, 180, 80, 30)]
    blobs = [(x + r.uniform(-8, 8), y, b, z) for x, y, b, z in blobs]
    c = canopy(W, H, blobs, seed, 2300, 22)
    c[222:, :, 3] = 0
    return bbox(c)


# ── stone, earth, buildings ──
def facets(w, h, seed, cell, amp):
    """broken-rock height: Voronoi facets with tilted planes plus grit"""
    r = rng(seed)
    n = int(w * h / cell ** 2) + 4
    px, py = r.random(n) * w, r.random(n) * h
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    X2, Y2 = X + (noise(w, h, cell, seed + 9) - 0.5) * cell * 0.8, Y + (noise(w, h, cell, seed + 8) - 0.5) * cell * 0.8
    best = np.full((h, w), 1e9, np.float32)
    second = best.copy()
    idx = np.zeros((h, w), int)
    for i in range(n):
        d = (X2 - px[i]) ** 2 + ((Y2 - py[i]) * 0.8) ** 2
        near = d < best
        second = np.where(near, best, np.minimum(second, d))
        idx = np.where(near, i, idx)
        best = np.minimum(best, d)
    tx, ty = r.normal(0, amp, n), r.normal(0, amp, n)
    crack = np.clip((np.sqrt(second) - np.sqrt(best)) / 4, 0, 1)
    z = tx[idx] * (X - px[idx]) + ty[idx] * (Y - py[idx])
    return z.astype(np.float32), crack.astype(np.float32), idx


def stone(mask, base, seed, cell=46, puff=60, amp=0.5, top=None, rim=0.5):
    h, w = mask.shape
    z, crack, idx = facets(w, h, seed, cell, amp)
    grit = noise(w, h, 14, seed + 1, 4) * 12
    img = solid(mask, base, puff, 0, cv2.GaussianBlur(z, (0, 0), 1.2) + grit, rim=rim)
    v = rng(seed + 2).uniform(0.86, 1.12, idx.max() + 1)[idx][:, :, None]
    img[:, :, :3] = np.clip(img[:, :, :3] * v * (0.62 + 0.38 * cv2.GaussianBlur(crack, (0, 0), 0.8)[:, :, None]), 0, 255)
    return img


def grass_fringe(c, xs, ys, seed, L=16, n=700, dark=(52, 118, 26), hi=(176, 214, 58)):
    """blades along a line (xs, ys), hanging both ways"""
    r = rng(seed)
    for i in r.integers(0, len(xs), n):
        x, y = xs[i] + r.normal(0, 2), ys[i] + r.uniform(-2, 7)
        a = -np.pi / 2 + r.normal(0, 0.5)
        l = L * r.uniform(0.5, 1.2)
        if r.random() < 0.3:
            a, l = np.pi / 2 + r.normal(0, 0.4), l * 0.7
        t = r.random()
        col = [float(d + (h - d) * t) for d, h in zip(dark, hi)] + [255.0]
        p = np.array([[x - 1.6, y], [x + np.cos(a) * l, y + np.sin(a) * l], [x + 1.6, y]]) * 16
        cv2.fillPoly(c, [p.astype(np.int32)], col, cv2.LINE_AA, 4)


def rocks(seed, base=(146, 130, 116), grass=True):
    W, H = 460, 300
    c = blank(W, H)
    over(c, stone(mask_of(W, H, [(170, 290), (150, 200), (190, 100), (262, 40), (330, 70), (392, 160), (404, 290)]), base, seed, 54, 80, 0.45))
    over(c, stone(mask_of(W, H, [(30, 292), (36, 220), (90, 160), (160, 170), (206, 230), (210, 292)]), np.array(base) * 1.05, seed + 3, 46, 60, 0.45))
    over(c, stone(mask_of(W, H, [(300, 292), (312, 236), (360, 206), (420, 232), (440, 292)]), np.array(base) * 0.96, seed + 5, 40, 46, 0.45))
    if grass:
        grass_fringe(c, np.linspace(24, 444, 400), np.full(400, 288.0), seed, 20, 420)
    return bbox(c)


def mesa(seed, k=1.0):
    W, H = 520, 620
    r = rng(seed)
    c = blank(W, H)
    j = lambda: r.uniform(-12, 12)
    pts = [(4, 612), (60 + j(), 520), (84, 500), (92 + j(), 400), (116, 388), (112 + j(), 250), (136, 236), (132 + j(), 104), (200, 92 + j()), (300, 96 + j()), (388, 92), (394 + j(), 200), (416, 214),
           (410 + j(), 360), (440, 376), (446 + j(), 490), (470, 506), (516, 612)]
    m = mask_of(W, H, pts, False)
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    wob = (noise(W, H, 120, seed) - 0.5) * 46
    band = np.sin((Y + wob) / 17) * 0.5 + np.sin((Y + wob) / 41 + 1) * 0.5
    base = mix(np.broadcast_to(np.float32((206, 112, 62)), (H, W, 3)), np.float32((240, 168, 104)), np.clip(band * 0.6 + 0.4, 0, 1))
    flutes = np.abs(np.sin(X / 34 + noise(W, H, 130, seed + 1) * 6)) * 9 + noise(W, H, 30, seed + 2) * 13 + np.abs(band) * 11
    body = solid(m, base, 96, 0, flutes.astype(np.float32), rim=0.5)
    body[:, :, :3] *= (1.1 - 0.42 * np.clip((X - 190) / 220, 0, 1))[:, :, None]
    over(c, body)
    cap = mask_of(W, H, [(120, 106), (160, 88), (262, 82), (370, 80), (404, 94), (396, 108), (280, 114), (150, 116)])
    over(c, solid(cap, (250, 192, 128), 20, 0, noise(W, H, 18, seed + 3) * 10, rim=0.6))
    over(c, stone(mask_of(W, H, [(40, 614), (70, 556), (130, 540), (186, 580), (196, 614)]), (206, 122, 76), seed + 4, 36, 40, 0.4))
    over(c, stone(mask_of(W, H, [(380, 614), (398, 566), (440, 552), (486, 590), (492, 614)]), (188, 104, 64), seed + 5, 36, 36, 0.4))
    return bbox(resize(c, k))


def cactus():
    W, H = 260, 340
    c = blank(W, H)
    X = np.mgrid[0:H, 0:W][1].astype(np.float32)
    rib = (np.abs(np.sin(X / 6.2)) * 5).astype(np.float32)
    for p in ([(40, 210), (36, 130), (52, 108), (70, 130), (70, 186), (112, 196), (112, 226), (62, 232)], [(150, 176), (190, 168), (190, 104), (206, 84), (222, 104), (224, 190), (200, 206), (150, 210)], [(100, 336), (98, 80), (112, 34), (130, 22), (148, 34), (162, 80), (160, 336)]):
        over(c, solid(mask_of(W, H, p), (92, 158, 70), 24, 0.05, rib, rim=0.7))
    r = rng(3)
    for _ in range(150):
        x, y = r.integers(34, 226), r.integers(26, 330)
        if c[y, x, 3] > 250:
            cv2.line(c, (int(x), int(y)), (int(x + r.integers(-4, 5)), int(y - 5)), (250, 246, 210, 255), 1, cv2.LINE_AA)
    return bbox(c)


def windmill():
    W, H = 360, 620
    c = blank(W, H)
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    tw = [(84, 612), (116, 220), (244, 220), (276, 612)]
    z, crack, idx = facets(W, H, 4, 30, 0.12)
    half = 64 + (Y - 220) / 392 * 32
    u = np.clip((X - 180) / half, -1, 1)
    shade = np.clip(0.5 + 0.75 * (np.sqrt(1 - u * u) * 0.56 - u * 0.62), 0.42, 1.2)
    v = rng(5).uniform(0.93, 1.05, idx.max() + 1)[idx]
    t = np.ones((H, W, 3), np.float32) * np.float32((246, 226, 192)) * (shade * v * (0.8 + 0.2 * crack))[:, :, None]
    over(c, np.dstack([np.clip(t, 0, 255), mask_of(W, H, tw, False)]).astype(np.float32))
    for y in (300, 420):  # windows
        over(c, solid(mask_of(W, H, [(160, y), (160, y - 26), (180, y - 40), (200, y - 26), (200, y)], False), (108, 66, 34), 8))
        over(c, solid(mask_of(W, H, [(166, y - 5), (166, y - 24), (180, y - 33), (194, y - 24), (194, y - 5)], False), (120, 196, 232), 30, 0.4))
    plank = (np.abs(np.sin(X / 5)) ** 8 * 6).astype(np.float32)
    over(c, solid(mask_of(W, H, [(144, 612), (144, 520), (160, 494), (180, 486), (200, 494), (216, 520), (216, 612)], False), (138, 84, 44), 10, 0, plank, rim=0.4))
    shingle = (np.abs(np.sin(Y / 9)) * 6 + np.abs(np.sin(X / 9 + (Y // 28) * 1.5)) ** 6 * 4).astype(np.float32)
    over(c, solid(mask_of(W, H, [(84, 232), (132, 130), (180, 74), (228, 130), (276, 232), (180, 246)], False), (214, 74, 48), 56, 0, shingle, rim=0.7))
    grass_fringe(c, np.linspace(70, 290, 220), np.full(220, 606.0), 9, 18, 220)
    return bbox(c)


def sails():
    S = 620
    c = blank(S, S)
    Y, X = np.mgrid[0:S, 0:S].astype(np.float32)
    cloth = blank(S, S)
    m = mask_of(S, S, [(322, 60), (382, 48), (382, 252), (322, 262)], False)
    over(cloth, solid(m, (255, 246, 226), 40, 0, (noise(S, S, 60, 2) * 14).astype(np.float32)))
    for y in range(66, 262, 32):
        cv2.line(cloth, (318, y), (386, y - 6), (150, 96, 52, 255), 5, cv2.LINE_AA)
    over(cloth, solid(mask_of(S, S, [(304, 20), (318, 20), (320, 310), (300, 310)], False), (168, 108, 58), 8, rim=0.6))
    cv2.line(cloth, (384, 44), (384, 254), (150, 96, 52, 255), 6, cv2.LINE_AA)
    for k in range(4):
        over(c, warp(cloth, cv2.getRotationMatrix2D((310, 310), 90 * k, 1), (S, S)))
    over(c, solid(mask_of(S, S, [(282, 310), (290, 290), (310, 282), (330, 290), (338, 310), (330, 330), (310, 338), (290, 330)]), (196, 70, 44), 26, 0.5, rim=0.5))
    return c


def hay():
    S = 340
    c = blank(S, S - 60)
    r = rng(8)
    cx, cy, R = 150, 150, 122
    side = mask_of(S, S - 60, [(150, 28), (240, 34), (306, 90), (316, 160), (296, 226), (240, 270), (150, 272)])
    over(c, solid(side, (206, 150, 48), 60, 0, (noise(S, S - 60, (60, 6), 2) * 14).astype(np.float32)))
    Y, X = np.mgrid[0:S - 60, 0:S].astype(np.float32)
    d = np.hypot((X - cx) / 0.94, Y - cy)
    disc = np.clip((R - d), 0, 1)
    ring = np.sin(d / 4.4 + np.arctan2(Y - cy, X - cx))
    f = np.float32((240, 192, 84))[None, None] * (0.98 + 0.14 * ring - 0.18 * np.clip((Y - cy + (X - cx) * 0.5) / R, -1, 1) - 0.25 * np.clip((d - R * 0.84) / (R * 0.16), 0, 1))[:, :, None]
    over(c, np.dstack([np.clip(f, 0, 255), disc * 255]).astype(np.float32))
    for _ in range(1500):
        a, q = r.uniform(0, 6.28), R * np.sqrt(r.random())
        x, y = cx + np.cos(a) * q * 0.94, cy + np.sin(a) * q
        t = a + np.pi / 2 + r.normal(0, 0.3)
        s = r.uniform(0.7, 1.12) * (1.06 - 0.22 * (y - cy) / R)
        col = [min(255.0, v * s) for v in (250, 206, 104)] + [255.0]
        cv2.line(c, (int(x), int(y)), (int(x + np.cos(t) * 13), int(y + np.sin(t) * 13)), col, 1, cv2.LINE_AA)
    grass_fringe(c, np.linspace(60, 300, 200), np.full(200, 272.0), 3, 16, 200)
    return bbox(c)


def lighthouse():
    W, H = 420, 800
    c = blank(W, H)
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    half = 46 + (Y - 190) / 520 * 34
    u = np.clip((X - 210) / half, -1, 1)
    shade = np.clip(0.48 + 0.75 * (np.sqrt(1 - u * u) * 0.56 - u * 0.62), 0.4, 1.2)
    sw = np.floor(((Y - 190) - 10 * np.sqrt(1 - u * u)) / 104).astype(int) % 2
    base = np.where(sw[:, :, None] == 0, np.float32((250, 244, 232)), np.float32((222, 66, 50)))
    wear = 0.9 + 0.14 * noise(W, H, (16, 40), 5)
    over(c, np.dstack([np.clip(base * (shade * wear)[:, :, None], 0, 255), mask_of(W, H, [(164, 190), (256, 190), (290, 712), (130, 712)], False)]).astype(np.float32))
    for y in (330, 470, 600):
        over(c, solid(mask_of(W, H, [(198, y), (198, y - 24), (210, y - 34), (222, y - 24), (222, y)], False), (70, 92, 120), 8, 0.3))
    over(c, solid(mask_of(W, H, [(170, 110), (250, 110), (250, 178), (170, 178)], False), (255, 232, 140), 50, 0.5, amb=0.9, k=0.3))
    for x in (170, 190, 210, 230, 250):
        cv2.line(c, (x, 108), (x, 180), (70, 54, 58, 255), 4, cv2.LINE_AA)
    over(c, solid(mask_of(W, H, [(146, 176), (274, 176), (268, 200), (152, 200)], False), (86, 70, 76), 10, 0.2, rim=0.6))
    over(c, solid(mask_of(W, H, [(156, 114), (176, 72), (210, 44), (244, 72), (264, 114)], False), (206, 56, 44), 34, 0.3, rim=0.6))
    over(c, solid(mask_of(W, H, [(202, 46), (206, 24), (210, 16), (214, 24), (218, 46)]), (120, 90, 80), 5))
    for x in range(148, 276, 16):
        cv2.line(c, (x, 156), (x, 178), (90, 74, 80, 255), 3, cv2.LINE_AA)
    cv2.line(c, (146, 156), (274, 156), (110, 92, 96, 255), 4, cv2.LINE_AA)
    over(c, stone(mask_of(W, H, [(30, 792), (50, 730), (110, 690), (200, 702), (300, 686), (364, 722), (398, 792)]), (150, 140, 128), 31, 46, 60, 0.45))
    grass_fringe(c, np.linspace(30, 392, 300), np.full(300, 788.0), 4, 20, 300)
    grass_fringe(c, np.linspace(70, 190, 120), np.linspace(722, 696, 120), 5, 12, 120)
    return bbox(c)


def island(seed, fruit):
    W, H = 640, 620
    c = blank(W, H)
    r = rng(seed)
    j = lambda: r.uniform(-14, 14)
    under = [(60, 300), (110, 380 + j()), (190, 430 + j()), (230 + j(), 520), (300 + j(), 600), (352 + j(), 520), (420, 450 + j()), (520, 392 + j()), (584, 300), (320, 270)]
    over(c, stone(mask_of(W, H, under), (164, 138, 150), seed, 52, 110, 0.5))
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    c[:, :, :3] = mix(c[:, :, :3], (112, 110, 190), np.clip((Y - 330) / 330, 0, 0.6))
    over(c, solid(mask_of(W, H, [(44, 300), (110, 262), (320, 240), (540, 262), (602, 300), (560, 334), (440, 344), (320, 356), (190, 342), (90, 336)]), (140, 196, 62), 34, 0, (noise(W, H, 20, seed) * 10), rim=0.8))
    xs = np.linspace(52, 594, 600)
    grass_fringe(c, xs, 326 + 16 * np.sin((xs - 50) / 545 * np.pi), seed, 18, 1500)
    t = resize(tree(seed + 40, fruit), 0.42)
    over(c, t, 150 + int(r.integers(0, 60)), 300 - t.shape[0])
    b = resize(bush(seed + 7), 0.4)
    over(c, b, 380, 300 - b.shape[0])
    return bbox(c)


# ── clouds ──
def cumulus(seed, w=620, h=330, shadow=(150, 186, 232)):
    """puffs as lit spheres, carved by noise; bright sunny crown, sky-blue belly"""
    r = rng(seed)
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    nx, ny = noise(w, h, 70, seed + 1, 5) - 0.5, noise(w, h, 70, seed + 2, 5) - 0.5
    X2, Y2 = X + nx * 62, Y + ny * 62
    z = np.full((h, w), 0, np.float32)
    n = 24
    for i in range(n):
        t = (i + 0.5) / n
        env = np.sin(t * np.pi) ** 0.7
        bx = w * (0.13 + 0.74 * t) + r.uniform(-16, 16)
        br = (30 + 52 * env) * r.uniform(0.75, 1.15)
        by = h * 0.74 - r.random() * env * h * 0.42
        q = br * br - (X2 - bx) ** 2 - (Y2 - by) ** 2
        z = np.maximum(z, np.sqrt(np.clip(q, 0, None)) + r.uniform(0, 18) * (q > 0))
    z = z * np.clip((h * 0.86 - Y2) / 34, 0, 1)
    a = np.clip(z / 20, 0, 1)
    nn = normals(cv2.GaussianBlur(z, (0, 0), 3.2) * 0.9)
    lit = np.clip(nn @ np.array([-0.5, -0.7, 0.5]) * 0.9 + 0.22 - (Y - h * 0.5) / h * 0.7, 0, 1)
    col = mix(np.broadcast_to(np.float32(shadow), (h, w, 3)), np.float32((255, 254, 248)), np.clip(lit * 1.45, 0, 1))
    return bbox(np.dstack([col, cv2.GaussianBlur(a, (0, 0), 1.6) * 255]).astype(np.float32))


# ── pickups ──
def melon():
    W, H = 330, 270
    m = mask_of(W, H, [(16, 140), (40, 66), (110, 18), (200, 14), (284, 56), (314, 136), (286, 212), (204, 256), (110, 252), (40, 210)])
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    u = (X - 165) / 152
    lat = (Y - 135) / (122 * np.sqrt(np.clip(1.02 - u * u, 0.04, 1)))
    jag = (noise(W, H, 16, 4, 3) - 0.5) * 0.34
    s = np.sin(np.arcsin(np.clip(lat, -1, 1)) * 6.4 + 0.6 + jag * 4)
    base = mix(np.broadcast_to(np.float32((176, 208, 70)), (H, W, 3)), np.float32((24, 92, 34)), np.clip((s + 0.12) * 4, 0, 1))
    img = solid(m, base, 125, 0.75, amb=0.4, k=0.95, rim=0.5)
    over(img, solid(mask_of(W, H, [(14, 134), (24, 126), (34, 136), (26, 148)]), (150, 120, 60), 8))
    return bbox(img)


def acorn():
    W, H = 240, 280
    c = blank(W, H)
    X = np.mgrid[0:H, 0:W][1].astype(np.float32)
    over(c, solid(mask_of(W, H, [(36, 110), (120, 92), (204, 110), (200, 180), (164, 236), (120, 270), (76, 236), (40, 180)]), (255, 190, 40), 80, 0.95, np.abs(np.sin(X / 15)) * 4, amb=0.5, k=0.85, rim=0.8))
    Y = np.mgrid[0:H, 0:W][0].astype(np.float32)
    scale = (np.abs(np.sin((X + Y) / 11)) + np.abs(np.sin((X - Y) / 11))) * 7
    over(c, solid(mask_of(W, H, [(18, 112), (40, 62), (120, 34), (200, 62), (222, 112), (180, 128), (120, 132), (60, 128)]), (156, 92, 40), 44, 0.2, scale, rim=0.7))
    over(c, solid(mask_of(W, H, [(110, 42), (108, 14), (122, 8), (132, 16), (130, 42)]), (124, 74, 34), 10))
    return bbox(c)


def star():
    S = 300
    pts = [(150 + np.cos(-np.pi / 2 + i * np.pi / 5) * (138 if i % 2 == 0 else 68), 158 + np.sin(-np.pi / 2 + i * np.pi / 5) * (138 if i % 2 == 0 else 68)) for i in range(10)]
    c = blank(S, S)
    m = mask_of(S, S, pts, False)
    m = (cv2.GaussianBlur(m, (0, 0), 7) > 118).astype(np.uint8) * 255
    over(c, solid(cv2.dilate(m, np.ones((9, 9), np.uint8)), (150, 78, 14), 14))
    Y, X = np.mgrid[0:S, 0:S].astype(np.float32)
    a = np.arctan2(Y - 158, X - 150) + np.pi / 2
    k = np.floor(a / (np.pi / 5))
    f = np.where(k % 2 == 0, 1.12, 0.84)[:, :, None]
    over(c, solid(m, np.float32((255, 200, 44))[None, None] * f, 30, 0.6, amb=0.62, k=0.6, rim=0.8))
    return bbox(c)


def pear():
    p = resize(ref(C.PEAR), 2.0)
    c = blank(p.shape[1], p.shape[0] + 34)
    W, H = c.shape[1], c.shape[0]
    over(c, p, 0, 34)
    over(c, solid(mask_of(W, H, [(66, 52), (70, 26), (84, 8), (92, 14), (82, 32), (78, 54)]), (126, 80, 40), 7, rim=0.6))
    leaf_sprite(c, 70, 40, 56, np.pi + 0.35, np.float32((92, 158, 44)), None)
    return c


def gem():
    return resize(ref(C.GEM), 1.6)


def feather():
    W, H = 150, 300
    c = blank(W, H)
    m = mask_of(W, H, [(74, 8), (116, 60), (128, 140), (108, 214), (78, 250), (44, 214), (24, 140), (36, 60)])
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    v = np.abs(np.sin((Y + np.abs(X - 76) * 0.9) / 5)) * 5
    over(c, solid(m, mix(np.broadcast_to(np.float32((250, 250, 255)), (H, W, 3)), np.float32((120, 196, 246)), np.clip((Y - 120) / 130, 0, 1)), 46, 0, v.astype(np.float32), amb=0.6, k=0.55))
    cv2.line(c, (76, 24), (76, 292), (255, 246, 214, 255), 4, cv2.LINE_AA)
    return bbox(c)


# ── boomerangs: elbow at the canvas centre, arms along the old V so the spin still looks centred ──
def woodie():
    img = ref(C.BOOMERANG)
    # the reference blade is an L: turn it so the elbow points up and centre it
    M = cv2.getRotationMatrix2D((250, 120), 44, 1.0)
    big = blank(700, 700)
    over(big, img, 160, 220)
    M = cv2.getRotationMatrix2D((350, 350), 46, 1.0)
    return bbox(warp(big, M, (700, 700)))


def tri_wing():
    S = 420
    c = blank(S, S)
    Y, X = np.mgrid[0:S, 0:S].astype(np.float32)
    arm = blank(S, S)
    brush = (noise(S, S, (9, 160), 3, 2) * 1.6).astype(np.float32)
    over(arm, solid(mask_of(S, S, [(176, 214), (170, 130), (182, 50), (216, 14), (240, 40), (246, 130), (240, 214)]), (74, 168, 236), 30, 0.8, brush, amb=0.5, k=0.8, rim=0.8))
    over(arm, solid(mask_of(S, S, [(172, 84), (180, 58), (243, 58), (246, 84)], False), (255, 210, 90), 9, 0.6, amb=0.55))
    over(arm, solid(mask_of(S, S, [(170, 134), (170, 122), (246, 122), (246, 134)], False), (224, 240, 255), 6, 0.5, amb=0.6))
    for k in range(3):
        over(c, warp(arm, cv2.getRotationMatrix2D((210, 210), 120 * k, 1), (S, S)))
    R = lambda q: [(210 + np.cos(t) * q, 210 + np.sin(t) * q) for t in np.linspace(0, 6.283, 14, endpoint=False)]
    over(c, solid(mask_of(S, S, R(52)), (44, 112, 178), 30, 0.6, rim=0.6))
    over(c, solid(mask_of(S, S, R(27)), (255, 206, 84), 22, 0.9, amb=0.55, rim=0.6))
    return bbox(c)


def featherlight():
    W, H = 560, 380
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    c = blank(W, H)
    wing = blank(W, H)
    r = rng(6)
    for i in range(13):  # layered vanes, tip to elbow
        t = i / 12
        x, y = 60 + 190 * t, 246 - 160 * t
        L = 128 - 46 * t
        a = np.radians(64 + 26 * t)
        f = blank(W, H)
        ca, sa = np.cos(a), np.sin(a)
        P = [(0, -11), (L * 0.6, -15), (L, 0), (L * 0.6, 15), (0, 11)]
        m = mask_of(W, H, [(x + u * ca - v * sa, y + u * sa + v * ca) for u, v in P])
        col = mix(np.float32((255, 244, 218))[None, None], np.float32((240, 170, 70))[None, None], np.float32([[0.75 if i % 3 == 0 else 0.08]]))[0, 0]
        over(wing, solid(m, col, 13, 0, (np.abs(np.sin((X * ca + Y * sa + np.abs(-X * sa + Y * ca)) / 4)) * 2).astype(np.float32), amb=0.55, k=0.62, rim=0.5))
    spar = solid(mask_of(W, H, [(40, 272), (50, 236), (140, 160), (220, 84), (282, 46), (288, 94), (236, 126), (160, 198), (70, 270)]), (222, 176, 104), 20, 0.35, (noise(W, H, 40, 3) * 5).astype(np.float32), rim=0.8)
    over(wing, spar)
    over(c, wing); over(c, wing[:, ::-1])
    over(c, solid(mask_of(W, H, [(252, 60), (280, 36), (308, 60), (312, 96), (280, 112), (248, 96)]), (176, 112, 52), 24, 0.5, rim=0.8))
    over(c, solid(mask_of(W, H, [(266, 74), (280, 60), (294, 74), (280, 90)]), (110, 220, 250), 12, 0.9, amb=0.6))
    return bbox(c)

def v_blade(W, H, tip, elbow, t):
    """outline of a V boomerang, elbow up: `tip` (x, y) of the left arm, `elbow` (x, y), t = half thickness"""
    (tx, ty), (ex, ey) = tip, elbow
    L = [(tx - t * 0.5, ty - t * 0.2), (tx + t * 0.1, ty - t * 1.1), ((tx + ex) / 2 - t * 0.75, (ty + ey) / 2 - t * 0.85), (ex - t * 0.9, ey - t * 0.55), (ex, ey - t * 0.8)]
    U = [(ex, ey + t * 1.1), ((tx + ex) / 2 + t * 0.55, (ty + ey) / 2 + t * 0.95), (tx + t * 0.9, ty + t * 0.75), (tx, ty + t * 0.7)]
    m = lambda P: [(2 * ex - x, y) for x, y in P]
    return mask_of(W, H, L + m(L[:-1])[::-1] + m(U[1:])[::-1] + U[:1] + U[1:])


def band(W, H, m, x0, x1, col, h=7, gloss=0.6):
    """paint a strip of the blade between two x, on both arms"""
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    cx = W / 2
    k = ((np.abs(X - cx) >= x0) & (np.abs(X - cx) <= x1)).astype(np.float32)
    return solid(m * cv2.GaussianBlur(k, (0, 0), 0.8), col, h, gloss, amb=0.6, rim=0.4)


def magnet():
    W, H = 460, 360
    c = blank(W, H)
    m = v_blade(W, H, (62, 300), (230, 78), 42)
    over(c, solid(m, (226, 48, 52), 34, 0.9, amb=0.5, k=0.8, rim=0.8))
    over(c, band(W, H, m, 118, 230, (226, 232, 240), 20, 1.0))
    over(c, band(W, H, m, 110, 119, (96, 30, 40), 5, 0.3))
    over(c, solid(mask_of(W, H, [(244, 62), (212, 104), (230, 104), (216, 138), (252, 94), (233, 94)], False), (255, 226, 92), 8, 0.9, amb=0.7))
    return bbox(c)


def bouncy():
    W, H = 460, 340
    c = blank(W, H)
    m = v_blade(W, H, (70, 272), (230, 92), 52)
    over(c, solid(m, (92, 206, 96), 48, 1.2, amb=0.55, k=0.8, rim=0.9))
    for x0 in (64, 104, 144):  # spring rings round the rubber
        over(c, band(W, H, m, x0, x0 + 13, (255, 238, 120), 9, 0.9))
    R = lambda cx, cy, q: [(cx + np.cos(t) * q, cy + np.sin(t) * q) for t in np.linspace(0, 6.283, 14, endpoint=False)]
    over(c, solid(mask_of(W, H, R(230, 92, 34)), (255, 120, 170), 28, 1.3, amb=0.55, rim=0.7))
    return bbox(c)


def windrider():
    W, H = 560, 360
    c = blank(W, H)
    wing = blank(W, H)
    for k, (dy, col) in enumerate((((66, (70, 190, 200))), (34, (140, 226, 226)), (0, (236, 252, 252)))):  # three swept sails
        P = [(26 + k * 10, 250 + dy * 0.55), (70, 180 + dy * 0.7), (160, 100 + dy), (262, 52 + dy * 0.8), (280, 70 + dy), (280, 108 + dy), (190, 146 + dy), (110, 206 + dy * 0.8)]
        over(wing, solid(mask_of(W, H, P), col, 20, 0.9, amb=0.55, k=0.7, rim=0.7))
    over(c, wing); over(c, wing[:, ::-1])
    over(c, solid(mask_of(W, H, [(252, 64), (280, 34), (308, 64), (304, 150), (280, 186), (256, 150)]), (34, 112, 150), 24, 0.8, rim=0.8))
    for q, w in ((24, 7), (12, 6)):  # a wind swirl on the hub
        cv2.ellipse(c, (280, 96), (q, q), 0, 20, 290, (236, 252, 252, 255), w, cv2.LINE_AA)
    return bbox(c)


def golden():
    W, H = 460, 350
    c = blank(W, H)
    m = v_blade(W, H, (60, 292), (230, 82), 44)
    over(c, solid(m, (250, 184, 36), 36, 1.5, amb=0.5, k=0.95, rim=1.0))
    over(c, band(W, H, m, 128, 146, (255, 240, 160), 9, 1.2))
    over(c, band(W, H, m, 62, 72, (176, 104, 20), 5, 0.4))
    R = lambda q, n=18: [(230 + np.cos(t) * q, 88 + np.sin(t) * q) for t in np.linspace(0, 6.283, n, endpoint=False)]
    over(c, solid(mask_of(W, H, R(46)), (255, 214, 70), 14, 1.2, amb=0.6, rim=0.9))
    over(c, solid(mask_of(W, H, R(33)), (238, 160, 28), 8, 0.6, amb=0.6))
    star = [(230 + np.sin(i * np.pi / 5) * (25 if i % 2 == 0 else 11), 88 - np.cos(i * np.pi / 5) * (25 if i % 2 == 0 else 11)) for i in range(10)]
    over(c, solid(mask_of(W, H, star, False), (255, 246, 190), 8, 1.0, amb=0.7))
    return bbox(c)


def comet():
    W, H = 520, 370
    c = blank(W, H)
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.clip((np.abs(X - 260) - 40) / 190, 0, 1)
    flame = blank(W, H)
    for k, (g, col) in enumerate(((34, (255, 96, 40)), (18, (255, 190, 60)))):  # burning tips
        P = [(84 - g * 1.5, 332 + g * 0.5), (60 - g * 0.6, 270), (96, 214 - g), (150, 190 - g * 0.5), (150, 250 + g), (110, 300 + g * 0.8)]
        over(flame, solid(mask_of(W, H, P), col, 18, 0.5, amb=0.8, k=0.4))
    over(c, flame); over(c, flame[:, ::-1])
    m = v_blade(W, H, (96, 290), (260, 84), 40)
    col = mix(np.broadcast_to(np.float32((66, 52, 150)), (H, W, 3)), np.float32((232, 92, 150)), d)
    over(c, solid(m, col, 32, 1.0, amb=0.5, k=0.85, rim=0.9))
    r = rng(9)
    for _ in range(46):
        x, y = int(r.uniform(90, 430)), int(r.uniform(60, 320))
        if m[y, x] > 0.9 * m.max():
            cv2.circle(c, (x, y), int(r.integers(1, 4)), (255, 250, 220, 255), -1, cv2.LINE_AA)
    over(c, solid(mask_of(W, H, [(260, 42), (271, 76), (304, 88), (271, 100), (260, 134), (249, 100), (216, 88), (249, 76)], False), (255, 236, 130), 10, 1.2, amb=0.75))
    return bbox(c)



def twins():
    W, H = 460, 340
    c = blank(W, H)
    m = v_blade(W, H, (64, 276), (230, 88), 44)
    X = np.mgrid[0:H, 0:W][1].astype(np.float32)
    col = mix(np.broadcast_to(np.float32((255, 108, 168)), (H, W, 3)), np.float32((64, 170, 255)), np.clip((X - 222) / 16, 0, 1))
    over(c, solid(m, col, 36, 1.1, amb=0.55, k=0.8, rim=0.9))
    over(c, band(W, H, m, 112, 126, (255, 255, 255), 9, 0.8))
    for x, q in ((206, (255, 236, 130)), (254, (255, 236, 130))):  # two hearts of the pair
        over(c, solid(mask_of(W, H, [(x + np.cos(t) * 25, 88 + np.sin(t) * 25) for t in np.linspace(0, 6.283, 14, endpoint=False)]), q, 18, 1.2, amb=0.6, rim=0.7))
    return bbox(c)


def phantom():
    W, H = 480, 370
    c = blank(W, H)
    body = mask_of(W, H, [(34, 300), (40, 226), (120, 118), (196, 52), (240, 36), (284, 52), (360, 118), (440, 226), (446, 300), (418, 276), (398, 316), (370, 268), (330, 226),
                          (286, 168), (240, 146), (194, 168), (150, 226), (110, 268), (82, 316), (62, 276)])
    Y = np.mgrid[0:H, 0:W][0].astype(np.float32)
    over(c, solid(body, mix(np.broadcast_to(np.float32((238, 236, 255)), (H, W, 3)), np.float32((150, 120, 236)), np.clip((Y - 110) / 200, 0, 1)), 40, 0.9, amb=0.62, k=0.6, rim=0.9))
    for x in (214, 266):
        cv2.ellipse(c, (x, 92), (13, 19), 0, 0, 360, (52, 34, 92, 255), -1, cv2.LINE_AA)
        cv2.circle(c, (x - 4, 84), 5, (255, 255, 255, 255), -1, cv2.LINE_AA)
    cv2.ellipse(c, (240, 120), (11, 8), 0, 0, 360, (92, 50, 130, 255), -1, cv2.LINE_AA)
    return bbox(c)


def frog():
    W, H = 480, 380
    c = blank(W, H)
    m = v_blade(W, H, (66, 316), (240, 110), 46)
    over(c, solid(m, (108, 204, 70), 36, 1.0, amb=0.52, k=0.8, rim=0.9))
    over(c, band(W, H, m, 134, 148, (64, 150, 52), 8, 0.5)); over(c, band(W, H, m, 96, 108, (64, 150, 52), 8, 0.5))
    dot = lambda x, y, r, col, h: over(c, solid(mask_of(W, H, [(x + np.cos(t) * r, y + np.sin(t) * r) for t in np.linspace(0, 6.283, 16, endpoint=False)]), col, h, 1.0, amb=0.6, rim=0.7))
    for x in (194, 286):
        dot(x, 66, 40, (122, 216, 80), 26); dot(x, 62, 27, (255, 255, 250), 14)
        cv2.circle(c, (x + (4 if x < 240 else -4), 64), 15, (30, 34, 40, 255), -1, cv2.LINE_AA); cv2.circle(c, (x - 2, 57), 5, (255, 255, 255, 255), -1, cv2.LINE_AA)
    cv2.ellipse(c, (240, 112), (34, 18), 0, 15, 165, (38, 92, 36, 255), 7, cv2.LINE_AA)
    for x in (182, 298):
        cv2.ellipse(c, (x, 122), (14, 9), 0, 0, 360, (255, 150, 150, 255), -1, cv2.LINE_AA)
    return bbox(c)


def shell():
    W, H = 460, 350
    c = blank(W, H)
    m = v_blade(W, H, (66, 288), (230, 92), 48)
    over(c, solid(m, (120, 186, 96), 34, 0.8, amb=0.52, k=0.8, rim=0.7))
    dome = mask_of(W, H, [(128, 178), (138, 104), (180, 52), (230, 36), (280, 52), (322, 104), (332, 178), (280, 158), (230, 150), (180, 158)])
    over(c, solid(dome, (190, 112, 48), 60, 1.2, amb=0.5, k=0.9, rim=0.9))
    for P in ([(230, 62), (262, 82), (258, 120), (230, 134), (202, 120), (198, 82)], [(184, 74), (186, 122), (156, 144), (146, 116)], [(276, 74), (314, 116), (304, 144), (274, 122)]):
        over(c, solid(mask_of(W, H, P), (238, 178, 84), 16, 1.0, amb=0.58, rim=0.6))
    return bbox(c)


def clover():
    W, H = 470, 350
    c = blank(W, H)
    m = v_blade(W, H, (62, 290), (235, 92), 40)
    over(c, solid(m, (255, 214, 72), 34, 1.1, amb=0.55, k=0.85, rim=0.9))
    over(c, band(W, H, m, 122, 138, (48, 160, 78), 9, 0.6))
    t = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    r = 76 * (0.34 + 0.66 * np.abs(np.sin(2 * t)) ** 0.55)
    over(c, solid(mask_of(W, H, list(zip(235 + r * np.cos(t), 98 + r * np.sin(t)))), (54, 184, 84), 26, 1.1, amb=0.52, k=0.85, rim=0.9))
    for a in (45, 135, 225, 315):
        q = np.radians(a); cv2.line(c, (235, 98), (int(235 + 44 * np.cos(q)), int(98 + 44 * np.sin(q))), (176, 240, 150, 255), 5, cv2.LINE_AA)
    return bbox(c)


def snowball():
    W = H = 440
    c = blank(W, H)
    cx = 220
    for k in range(3):  # three icy blades with barbs
        q = np.radians(-90 + 120 * k); u, v = np.array([np.cos(q), np.sin(q)]), np.array([-np.sin(q), np.cos(q)])
        at = lambda a, b: tuple(np.array([cx, cx]) + u * a + v * b)
        over(c, solid(mask_of(W, H, [at(0, -30), at(90, -26), at(112, -66), at(140, -62), at(138, -24), at(184, -22), at(206, 0), at(184, 22), at(138, 24), at(140, 62), at(112, 66), at(90, 26), at(0, 30)]),
                      (150, 214, 255) if k else (186, 230, 255), 28, 1.3, amb=0.6, k=0.7, rim=1.0))
    t = np.linspace(0, 2 * np.pi, 6, endpoint=False) + 0.52
    over(c, solid(mask_of(W, H, [(cx + 62 * np.cos(a), cx + 62 * np.sin(a)) for a in t]), (250, 253, 255), 26, 1.2, amb=0.66, rim=0.8))
    over(c, solid(mask_of(W, H, [(cx + 30 * np.cos(a), cx + 30 * np.sin(a)) for a in t]), (96, 176, 250), 14, 1.2, amb=0.6, rim=0.8))
    return bbox(c)


def pigeon():
    W, H = 500, 350
    c = blank(W, H)
    for d, col in ((0, (150, 164, 196)), (1, (222, 230, 244))):  # two rows of feathers per wing
        g = 34 * (1 - d)
        L = [(250, 92), (170, 78 + g * 0.3), (92, 150 + g), (40, 262 + g), (84, 244 + g), (98, 286 + g * 0.8), (134, 236 + g), (160, 262 + g * 0.8), (186, 200 + g), (250, 178)]
        over(c, solid(mask_of(W, H, L + [(500 - x, y) for x, y in L[::-1]]), col, 30, 0.8, amb=0.55, k=0.8, rim=0.8))
    t = np.linspace(0, 2 * np.pi, 18, endpoint=False)
    over(c, solid(mask_of(W, H, [(250 + 58 * np.cos(a), 108 + 64 * np.sin(a)) for a in t]), (244, 247, 255), 40, 0.9, amb=0.58, rim=0.8))
    over(c, solid(mask_of(W, H, [(232, 118), (268, 118), (250, 152)]), (255, 168, 50), 14, 0.9, amb=0.6, rim=0.6))
    for x in (228, 272):
        cv2.circle(c, (x, 94), 11, (36, 34, 56, 255), -1, cv2.LINE_AA); cv2.circle(c, (x - 3, 90), 4, (255, 255, 255, 255), -1, cv2.LINE_AA)
    return bbox(c)


def sign():
    W, H = 220, 300
    c = blank(W, H)
    grain = (noise(W, H, (70, 7), 3) * 10).astype(np.float32)
    over(c, solid(mask_of(W, H, [(98, 296), (99, 60), (121, 58), (123, 296)], False), (134, 88, 50), 12, 0, bark(W, H, 2) * 0.5, rim=0.6))
    over(c, solid(mask_of(W, H, [(10, 24), (20, 12), (204, 16), (212, 30), (208, 92), (196, 104), (16, 100), (8, 88)]), (206, 150, 88), 11, 0, grain, rim=0.8))
    for x, y in ((26, 30), (192, 34), (26, 84), (192, 88)):
        cv2.circle(c, (x, y), 5, (96, 84, 80, 255), -1, cv2.LINE_AA)
        cv2.circle(c, (x - 1, y - 1), 2, (220, 214, 206, 255), -1, cv2.LINE_AA)
    grass_fringe(c, np.linspace(84, 138, 60), np.full(60, 292.0), 4, 18, 70)
    return c


def flag():
    W, H = 200, 300
    c = blank(W, H)
    X, Y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    over(c, solid(mask_of(W, H, [(26, 26), (70, 14), (120, 40), (190, 34), (160, 74), (188, 114), (120, 118), (70, 94), (26, 108)]), (255, 196, 44), 40, 0.1, (np.sin(X / 15 + Y / 60) * 7).astype(np.float32), amb=0.55, rim=0.4))
    over(c, resize(star(), 0.19), 72, 42)
    over(c, solid(mask_of(W, H, [(18, 296), (19, 10), (31, 10), (32, 296)], False), (150, 98, 54), 7, 0.2, rim=0.7))
    over(c, solid(mask_of(W, H, [(14, 10), (25, 0), (36, 10), (25, 20)]), (255, 214, 90), 9, 0.8))
    grass_fringe(c, np.linspace(4, 48, 50), np.full(50, 292.0), 5, 16, 60)
    return c


def dandelion():
    """a seed head: hundreds of fine parachutes round a brown heart (a hazard, so it must not read as a cloud)"""
    S = 300
    c = blank(S, S)
    r = rng(17)
    Y, X = np.mgrid[0:S, 0:S].astype(np.float32)
    d = np.hypot(X - 150, Y - 150)
    over(c, np.dstack([np.full((S, S), 250), np.full((S, S), 244), np.full((S, S), 226), np.clip(1 - d / 138, 0, 1) ** 0.6 * 150]).astype(np.float32))
    for i in range(230):
        a, q = r.uniform(0, 6.283), 132 * np.sqrt(r.uniform(0.12, 1))
        x, y = 150 + np.cos(a) * q, 150 + np.sin(a) * q
        s = 0.80 + 0.2 * np.clip(0.5 - (np.cos(a) * 0.5 + np.sin(a) * 0.7), 0, 1)
        col = (255.0 * s, 252.0 * s, 240.0 * s, 255.0)
        cv2.line(c, (150, 150), (int(x), int(y)), (206.0, 186.0, 140.0, 255.0), 1, cv2.LINE_AA)
        for k in np.linspace(-1.15, 1.15, 9):
            cv2.line(c, (int(x), int(y)), (int(x + np.cos(a + k) * 19), int(y + np.sin(a + k) * 19)), col, 1, cv2.LINE_AA)
    over(c, solid(mask_of(S, S, [(150 + np.cos(t) * 19, 150 + np.sin(t) * 19) for t in np.linspace(0, 6.283, 12, endpoint=False)]), (150, 100, 52), 18, 0.2, rim=0.6))
    return bbox(c)


def glow():
    S = 160
    Y, X = np.mgrid[0:S, 0:S].astype(np.float32)
    d = np.hypot(X - 79.5, Y - 79.5) / 79.5
    a = np.clip(1 - d, 0, 1) ** 1.7 * 235
    return np.dstack([np.full((S, S), 255), np.full((S, S), 244), np.full((S, S), 196), a]).astype(np.float32)


def all_props():
    apple = ref(C.APPLE)
    P = {
        'sign': sign(), 'flag': flag(), 'glow': glow(), 'dandelion': dandelion(),
        'apple': apple, 'pear': pear(), 'melon': melon(), 'gem': gem(), 'acorn': acorn(), 'star': star(), 'feather': feather(),
        'woodie': woodie(), 'triWing': tri_wing(), 'featherlight': featherlight(),
        'magnet': magnet(), 'bouncy': bouncy(), 'windrider': windrider(), 'golden': golden(), 'comet': comet(), 'frog': frog(), 'shell': shell(), 'clover': clover(), 'snowball': snowball(), 'pigeon': pigeon(), 'twins': twins(), 'phantom': phantom(),
        'tree0': tree(1, apple), 'tree1': tree(12, apple), 'bush': bush(5), 'windmill': windmill(), 'sails': sails(), 'hay': hay(),
        'lighthouse': lighthouse(), 'rocks': rocks(3), 'mesa0': mesa(2), 'cactus': cactus(), 'island0': island(2, apple), 'island1': island(15, apple)[:, ::-1],
        'cloud0': cumulus(3), 'cloud1': cumulus(11, 560, 300), 'cloud2': cumulus(24, 480, 250),
    }
    return P


if __name__ == '__main__':
    import sys
    P = all_props()
    sheet = blank(2100, 1500)
    x = y = row = 0
    for n, im in P.items():
        im = resize(im, min(1, 330 / im.shape[0], 400 / im.shape[1]))
        if x + im.shape[1] > 2100:
            x, y, row = 0, y + row + 8, 0
        over(sheet, im, x, y)
        x += im.shape[1] + 10; row = max(row, im.shape[0])
        print(n, im.shape)
    save(sys.argv[1], sheet, (110, 180, 235))
