"""Parallax tiles per biome, periodic in x: a hazy far layer, a detailed mid layer, and the ground strip."""
import cv2
import numpy as np
import props as P
from fur import blank, light, mix, noise, normals, over, resize, rng, save, solid

W = 1280


def ridge(seed, base, amps, w=W):
    """periodic height line"""
    r = rng(seed)
    u = np.arange(w) / w * 2 * np.pi
    y = np.full(w, float(base))
    for k, a in amps:
        y += a * np.sin(u * k + r.uniform(0, 6.28))
    return y


def below(line, h):
    """soft mask and depth under a ridge line"""
    d = np.arange(h, dtype=np.float32)[:, None] - line[None, :].astype(np.float32)
    return np.clip(d + 0.5, 0, 1), np.clip(d, 0, None)


def paint(c, col, a):
    over(c, np.dstack([np.clip(np.broadcast_to(col, (*a.shape, 3)), 0, 255), a * 255]).astype(np.float32))


def mountains(c, seed, line, lit, dark, haze, depth=170, rough=70):
    """hazy ridged range: lit faces on the left of each spur"""
    h, w = c.shape[:2]
    a, d = below(line + (noise(w, 1, 60, seed, 4, True)[0] - 0.5) * 34, h)
    n1 = np.abs(noise(w, h, (rough * 1.2, rough * 2), seed + 1, 5, True) - 0.5)
    nrm = normals(cv2.GaussianBlur(n1, (0, 0), 1.2) * rough * 2.4)
    s = np.clip(light(nrm, amb=0.2, k=1.0), 0, 1)
    col = mix(np.broadcast_to(np.float32(dark), (h, w, 3)), np.float32(lit), s)
    col = mix(col, np.float32(haze), np.clip(d / depth, 0, 1) * 0.85)
    paint(c, col, a)


def meadow(c, seed, line, top, bottom, strokes=9000, tex=True, flowers=0, rim=(236, 246, 150)):
    """a sunlit grassy slope: broad light patches, then short blades, then a bright crest"""
    h, w = c.shape[:2]
    a, d = below(line, h)
    patch = noise(w, h, (260, 46), seed, 4, True)
    t = np.clip(d / (h - line.min() + 1) * 1.1 + (patch - 0.5) * 1.1, 0, 1)
    col = mix(np.broadcast_to(np.float32(top), (h, w, 3)), np.float32(bottom), t)
    crest = np.exp(-d / 7) * 0.55
    col = mix(col, np.float32(rim), crest)
    lay = np.dstack([col, a * 255]).astype(np.float32)
    r = rng(seed + 1)
    for _ in range(strokes):
        x, q = r.integers(0, w), r.random()
        y = int(line[x] + q * (h - line[x]))
        if y >= h:
            continue
        k = r.uniform(0.84, 1.2)
        v = [float(min(255, z * k)) for z in col[y, x]] + [255.0]
        l = 3 + 6 * q
        cv2.line(lay, (int(x), y), (int(x + r.normal(0, 1.6)), int(y - l)), v, 1, cv2.LINE_AA)
    for _ in range(flowers):
        x, q = r.integers(0, w), r.random() ** 0.6
        y = int(line[x] + 4 + q * (h - line[x] - 4))
        if y < h:
            f = [(255, 250, 240), (255, 214, 70), (255, 138, 120)][r.integers(0, 3)]
            cv2.circle(lay, (int(x), y), 1 + int(q * 1.6), (*f, 255.0), -1, cv2.LINE_AA)
    over(c, lay)


def stamp(c, spr, x, foot, k, haze=None, t=0.0, dark=1.0):
    """place a prop on the tile with wrap-around, tinted towards the haze"""
    s = resize(spr, k)
    s[:, :, :3] *= dark
    if haze is not None:
        s[:, :, :3] = mix(s[:, :, :3], np.float32(haze), np.full(s.shape[:2], t, np.float32))
    x, y = int(x - s.shape[1] / 2), int(foot - s.shape[0])
    for dx in (-W, 0, W):
        over(c, s, x + dx, y)


def fence(c, line, x0, n, k=1.0):
    pts = [(x0 + i * 26 * k, line[int(x0 + i * 26 * k) % W] + 12) for i in range(n)]
    for off in (14, 7):
        for p, q in zip(pts, pts[1:]):
            cv2.line(c, (int(p[0]), int(p[1] - off * k)), (int(q[0]), int(q[1] - off * k)), (150, 104, 62, 255.0), 3, cv2.LINE_AA)
    for x, y in pts:
        cv2.line(c, (int(x), int(y)), (int(x), int(y - 20 * k)), (122, 80, 46, 255.0), 4, cv2.LINE_AA)
        cv2.line(c, (int(x) - 1, int(y)), (int(x) - 1, int(y - 20 * k)), (186, 136, 84, 255.0), 1, cv2.LINE_AA)


def forest(c, S, line, x0, x1, seed, n, k, haze, t):
    r = rng(seed)
    xs = np.sort(r.uniform(x0, x1, n))
    for x in xs:
        stamp(c, S['tree0' if r.random() < 0.5 else 'tree1'], x % W, line[int(x) % W] + r.uniform(6, 16), k * r.uniform(0.75, 1.15), haze, t)


def cloud_tint(b):
    return ((150, 156, 232), (255, 248, 255)) if b == 5 else ((84, 118, 204), (206, 222, 255))


def tinted(spr, sh, top):
    """recolour a cloud and sink its lower half into the shadow tint so stacked banks stay apart"""
    s = spr.copy()
    f = np.clip((s[:, :, 0:1] - 150) / 105, 0, 1)
    y = np.linspace(0, 1, s.shape[0], dtype=np.float32)[:, None, None]
    f = f * np.clip(1.25 - y * 0.95, 0, 1)
    s[:, :, :3] = np.float32(sh) * (1 - f) + np.float32(top) * f
    return s


def far(b, S, h=360):
    c = blank(W, h)
    if b == 1:
        hz = (176, 220, 250)
        mountains(c, 1, ridge(1, 130, [(2, 34), (3, 22), (5, 10)]), (110, 170, 226), (52, 110, 190), hz)
        mountains(c, 2, ridge(5, 196, [(2, 20), (3, 18), (7, 6)]), (116, 190, 196), (54, 130, 160), (170, 220, 224), 130)
        l = ridge(9, 244, [(1, 14), (3, 16)]); meadow(c, 3, l, (150, 206, 120), (104, 176, 112), 3000)
        forest(c, S, l, 0, W, 4, 46, 0.085, (120, 190, 190), 0.42)
        l = ridge(12, 292, [(2, 14), (3, 9)]); meadow(c, 5, l, (172, 214, 92), (112, 178, 82), 4000)
        forest(c, S, l, 60, 1240, 8, 20, 0.11, (140, 200, 170), 0.22)
    elif b == 2:
        hz = (206, 234, 240)
        mountains(c, 21, ridge(21, 190, [(2, 24), (3, 16)]), (136, 190, 220), (88, 146, 196), hz, 120)
        l = ridge(22, 236, [(1, 18), (3, 14)]); meadow(c, 22, l, (206, 214, 110), (150, 192, 98), 3600)
        for x in (190, 700, 1080):
            stamp(c, S['windmill_full'], x, l[x] + 8, 0.12, hz, 0.35)
        forest(c, S, l, 300, 620, 23, 14, 0.075, (150, 200, 180), 0.35)
        l = ridge(25, 292, [(2, 12), (3, 8)]); meadow(c, 24, l, (238, 206, 92), (190, 190, 80), 5200)
        for x in (90, 420, 520, 900):
            stamp(c, S['hay'], x, l[x] + 9, 0.085, hz, 0.15)
    elif b == 3:
        Y = np.mgrid[0:h, 0:W][0].astype(np.float32)
        sea = mix(np.broadcast_to(np.float32((120, 206, 232)), (h, W, 3)), np.float32((28, 120, 186)), np.clip((Y - 214) / 140, 0, 1))
        n = noise(W, h, (90, 7), 31, 4, True)
        sea = mix(sea, (255, 255, 255), np.clip((n - 0.66) * 7, 0, 1) * np.clip((Y - 216) / 40, 0.25, 1) * 0.85)
        paint(c, sea, np.clip(Y - 213, 0, 1))
        for x0, w2, top, sd, t in ((250, 300, 130, 33, 0.3), (860, 420, 100, 37, 0.22), (560, 130, 176, 41, 0.35)):
            H2, r = 250, rng(sd)
            pts = [(6, 248)] + [(6 + 14 * np.sin(i), 248 - (228 - 0) * (i / 5)) for i in range(1, 6)] + [(w2 * 0.35, 14), (w2 * 0.7, 22), (w2 - 14, 16)] + [(w2 - 10 + 8 * np.cos(i), 22 + 226 * i / 5) for i in range(1, 6)]
            m = P.mask_of(w2 + 10, H2, pts, False)
            s = P.stone(m, (255, 236, 196), sd, 70, 70, 0.1)
            flu = np.abs(np.sin(np.mgrid[0:H2, 0:w2 + 10][1] / 9 + noise(w2 + 10, H2, 60, sd) * 4))[:, :, None]
            s[:, :, :3] = np.clip(s[:, :, :3] * np.float32((1.2, 1.1, 0.96)) * (0.84 + 0.26 * flu), 0, 255)
            P.grass_fringe(s, np.linspace(8, w2 - 8, 300), np.full(300, 18.0), sd, 9, 900, (84, 150, 60), (186, 214, 92))
            s[:, :, :3] = mix(s[:, :, :3], (196, 216, 226), np.full(m.shape, t, np.float32))
            s[H2 - 14:, :, 3] *= np.linspace(1, 0.2, 14)[:, None]
            over(c, s, x0, top)
        stamp(c, S['lighthouse'], 960, 122, 0.12, (180, 220, 240), 0.2)
    elif b == 4:
        hz = (255, 214, 168)
        for k, (sd, t, n) in enumerate(((2, 0.62, 7), (5, 0.34, 5))):
            r = rng(sd + 50)
            for i in range(n):
                stamp(c, S['mesa0' if (i + k) % 2 else 'mesa1'], (i + r.uniform(0.1, 0.7)) * W / n, 330 + k * 14, (0.34 + 0.1 * k) * r.uniform(0.7, 1.15), hz, t)
            l = ridge(40 + k, 282 + k * 34, [(2, 8), (5, 5)])
            a, d = below(l, h)
            nn = noise(W, h, (160, 18), 44 + k, 4, True)
            paint(c, mix(mix(np.broadcast_to(np.float32((244, 178, 116)), (h, W, 3)), np.float32((206, 122, 76)), np.clip(nn * 1.6 - 0.4, 0, 1)), hz, np.full((h, W), t * 0.8, np.float32)), a)
    else:
        sh, top = cloud_tint(b)
        r = rng(60 + b)
        for row, (y, k, t) in enumerate(((250, 0.62, 0.5), (310, 0.8, 0.28), (372, 1.0, 0.1))):
            for i in range(7):
                s = tinted(S['cloud%d' % r.integers(0, 3)], sh, top)
                stamp(c, s, (i + r.uniform(0, 0.8)) * W / 7, y + 40, k * r.uniform(0.8, 1.1), sh, t)
        a = np.clip((np.mgrid[0:h, 0:W][0] - 318) / 30, 0, 1).astype(np.float32)
        paint(c, mix(np.float32(sh)[None, None], np.float32(top)[None, None], np.float32([[0.55]])), a)
    return c


def mid(b, S, h=330):
    c = blank(W, h)
    if b == 1:
        l = ridge(101, 184, [(1, 26), (2, 20), (3, 10)]); meadow(c, 101, l, (176, 220, 62), (86, 164, 40), 14000, flowers=170)
        fence(c, l, 120, 12); fence(c, l, 820, 9)
        for x, k in ((70, 0.24), (470, 0.28), (540, 0.2), (760, 0.25), (1090, 0.27), (1160, 0.2)):
            stamp(c, S['tree0' if x % 20 else 'tree1'], x, l[x] + 16, k, (150, 206, 120), 0.1)
        for x in (330, 640, 980):
            stamp(c, S['bush'], x, l[x] + 18, 0.16)
    elif b == 2:
        l = ridge(111, 184, [(1, 22), (2, 22), (3, 8)]); meadow(c, 111, l, (222, 222, 84), (136, 182, 52), 14000, flowers=480)
        fence(c, l, 560, 14)
        for x in (160, 240, 900, 1200):
            stamp(c, S['hay'], x, l[x] + 18, 0.16)
        for x, k in ((430, 0.22), (1040, 0.25)):
            stamp(c, S['tree1'], x, l[x] + 14, k)
    elif b == 3:
        l = ridge(121, 196, [(1, 20), (2, 16), (4, 8)]); meadow(c, 121, l, (186, 208, 98), (112, 156, 72), 14000, flowers=260)
        for x, k in ((120, 0.22), (420, 0.16), (760, 0.26), (1100, 0.18)):
            stamp(c, S['rocks'], x, l[x] + 20, k)
        for x in (250, 620, 960):
            stamp(c, S['bush'], x, l[x] + 16, 0.14)
    elif b == 4:
        l = ridge(131, 196, [(1, 22), (2, 20), (5, 6)])
        a, d = below(l, h)
        n = noise(W, h, (220, 26), 131, 5, True)
        grit = normals(noise(W, h, (60, 22), 133, 3, True) * 14)
        col = mix(np.broadcast_to(np.float32((246, 178, 108)), (h, W, 3)), np.float32((190, 100, 58)), np.clip(d / 150 + (n - 0.5) * 1.2, 0, 1)) * light(grit, amb=0.55, k=0.8)[:, :, None]
        paint(c, mix(col, (255, 232, 178), np.exp(-d / 6) * 0.6), a)
        for x, k in ((180, 0.2), (620, 0.26), (1010, 0.22)):
            stamp(c, S['cactus'], x, l[x] + 14, k)
        for x, k in ((330, 0.2), (860, 0.16), (1180, 0.2)):
            stamp(c, S['rocks_red'], x, l[x] + 16, k)
    else:
        r = rng(141)
        sh, top = cloud_tint(b)
        for y, k, t in ((236, 0.6, 0.18), (306, 0.8, 0.0)):
            for i in range(8):
                stamp(c, tinted(S['cloud%d' % r.integers(0, 3)], sh, top), (i + r.uniform(0, 0.7)) * W / 8, y + 40, k * r.uniform(0.8, 1.1), sh, t)
        paint(c, mix(np.float32(sh)[None, None], np.float32(top)[None, None], np.float32([[0.7]])), np.clip((np.mgrid[0:h, 0:W][0] - 284) / 30, 0, 1).astype(np.float32))
    return c


def ground(b, S, w=1024, top=30, h=176):
    """the walking surface is at y = top; blades stand above it"""
    c = blank(w, h)
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    r = rng(200 + b)
    if b >= 5:
        z = noise(w, h, (90, 70), 205, 2, True) * 60
        lit = np.clip(light(normals(z), amb=0.45, k=0.8), 0, 1)
        col = mix(np.broadcast_to(np.float32((186, 190, 240)), (h, w, 3)), np.float32((255, 255, 255)), np.clip(lit * 1.3 - (Y - top) / h * 0.6, 0, 1))
        line = top + (noise(w, 1, 46, 7, 3, True)[0] - 0.5) * 16
        paint(c, col, below(line, h)[0])
        return c
    soil, deep = {1: ((176, 112, 62), (112, 66, 36)), 2: ((188, 126, 68), (124, 76, 40)), 3: ((166, 144, 116), (104, 88, 74)), 4: ((226, 142, 84), (160, 84, 48))}[b]
    d = Y - top
    n = noise(w, h, (70, 26), 210 + b, 5, True)
    grit = normals(noise(w, h, 22, 211 + b, 5, True) * 26)
    col = mix(np.broadcast_to(np.float32(soil), (h, w, 3)), np.float32(deep), np.clip(d / 150 + (n - 0.5) * 0.9, 0, 1)) * light(grit, amb=0.5, k=0.85)[:, :, None]
    paint(c, col, np.clip(d + 0.5, 0, 1))
    for _ in range(26):  # embedded stones, wrapping
        x, y, q = r.uniform(0, w), r.uniform(top + 48, h - 6), r.uniform(8, 22)
        m = P.mask_of(64, 48, [(32 + np.cos(a) * q * r.uniform(0.85, 1.15), 24 + np.sin(a) * q * 0.62 * r.uniform(0.85, 1.15)) for a in np.linspace(0, 6.28, 8, endpoint=False)])
        s = solid(m, np.float32(soil) * 0.6 + np.float32((96, 92, 88)) * r.uniform(0.5, 0.8), 12, 0.1, noise(64, 48, 12, int(x)) * 6, rim=0.4)
        for dx in (-w, 0, w):
            over(c, s, int(x - 32 + dx), int(y - 24))
    if b == 4:
        edge = top + 12 + (noise(w, 1, 50, 8, 3, True)[0] - 0.5) * 14
        crust = mix(np.broadcast_to(np.float32((255, 206, 140)), (h, w, 3)), np.float32((232, 158, 92)), np.clip(d / 18, 0, 1))
        paint(c, crust, np.clip(d + 0.5, 0, 1) * np.clip(edge[None] - Y, 0, 1))
        return c
    dark, hi = {1: ((44, 112, 22), (188, 224, 58)), 2: ((98, 136, 28), (238, 226, 88)), 3: ((84, 122, 46), (206, 214, 104))}[b]
    big = blank(w + 80, h)
    lo = np.clip(d / 24, 0, 1)
    turf = mix(np.broadcast_to(np.float32(hi) * 0.86, (h, w, 3)), np.float32(dark), lo)
    edge = top + 20 + (noise(w, 1, 40, 9, 3, True)[0] - 0.5) * 12
    sh = np.clip(1 - np.abs(Y - edge[None] - 5) / 12, 0, 1) * 0.5
    c[:, :, :3] = mix(c[:, :, :3], (40, 22, 12), sh)
    paint(c, turf, np.clip(d + 0.5, 0, 1) * np.clip(edge[None] - Y, 0, 1))
    for i in range(5200):  # blades, back (light, standing) to front (hanging over the soil)
        x, q = r.uniform(0, w), i / 5200
        y = top + 1 + q * 20
        a = -np.pi / 2 + r.normal(0, 0.42)
        L = r.uniform(8, 19) * (1 - 0.35 * q)
        if q > 0.75:
            a = np.pi / 2 + r.normal(0, 0.5)
        t = np.clip(r.random() * (1.15 - q * 0.8), 0, 1)
        col = [float(p + (s - p) * t) for p, s in zip(dark, hi)] + [255.0]
        for dx in (-w, 0, w):
            if -20 < x + dx < w + 20:
                p = np.array([[x + dx - 1.4, y], [x + dx + np.cos(a) * L, y + np.sin(a) * L], [x + dx + 1.4, y]]) * 16
                cv2.fillPoly(c, [p.astype(np.int32)], col, cv2.LINE_AA, 4)
    for _ in range(16 if b != 3 else 8):
        x, y = r.uniform(10, w - 10), top - r.uniform(0, 6)
        f = [(255, 252, 244), (255, 216, 74), (255, 150, 170)][r.integers(0, 3)]
        for a in np.linspace(0, 6.28, 5, endpoint=False):
            cv2.circle(c, (int((x + np.cos(a) * 2.6) * 16), int((y + np.sin(a) * 2.6) * 16)), 30, (*[float(v) for v in f], 255.0), -1, cv2.LINE_AA, 4)
        cv2.circle(c, (int(x * 16), int(y * 16)), 22, (240, 160, 40, 255.0), -1, cv2.LINE_AA, 4)
    return c


def sprites_for_layers(S):
    wm = blank(520, 760)
    over(wm, S['windmill'], 260 - S['windmill'].shape[1] // 2, 760 - S['windmill'].shape[0])
    sl = resize(S['sails'], 0.8)
    over(wm, sl, 260 - sl.shape[1] // 2, 760 - S['windmill'].shape[0] + 110 - sl.shape[0] // 2)
    S['windmill_full'] = P.bbox(wm)
    S['mesa1'] = P.mesa(9)
    S['rocks_red'] = P.rocks(6, (214, 128, 84), False)
    return S


if __name__ == '__main__':
    import sys
    S = sprites_for_layers(P.all_props())
    rows = []
    sky = {1: (70, 160, 240), 2: (120, 195, 240), 3: (110, 190, 235), 4: (250, 190, 130), 5: (150, 165, 240), 6: (70, 100, 190)}
    for b in range(1, 7):
        v = blank(W, 560)
        over(v, far(b, S), 0, 0); over(v, mid(b, S), 0, 135)
        g = ground(b, S); over(v, g, 0, 400); over(v, g, 1024, 400)
        a = v[:, :, 3:] / 255
        rows.append(np.dstack([v[:, :, :3] * a + np.float32(sky[b]) * (1 - a), np.full((560, W), 255, np.float32)]))
    save(sys.argv[1], np.concatenate([np.concatenate(rows[:3], 0), np.concatenate(rows[3:], 0)], 1))
