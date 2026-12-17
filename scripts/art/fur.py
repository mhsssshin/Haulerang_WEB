"""Fur, dome shading and small raster helpers shared by the sprite painters."""
import cv2
import numpy as np

LIGHT = np.array([-0.55, -0.62, 0.56])


def rng(seed):
    return np.random.default_rng(seed)


def blank(w, h):
    return np.zeros((h, w, 4), np.float32)


def over(dst, src, x=0, y=0):
    """alpha-composite src (RGBA float 0..255) onto dst in place"""
    h, w = src.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(dst.shape[1], x + w), min(dst.shape[0], y + h)
    if x1 <= x0 or y1 <= y0:
        return dst
    s = src[y0 - y:y1 - y, x0 - x:x1 - x].astype(np.float32)
    d = dst[y0:y1, x0:x1]
    a, b = s[:, :, 3:] / 255, d[:, :, 3:] / 255
    o = a + b * (1 - a)
    d[:, :, :3] = np.where(o > 0, (s[:, :, :3] * a + d[:, :, :3] * b * (1 - a)) / np.maximum(o, 1e-6), 0)
    d[:, :, 3:] = o * 255
    return dst


def smooth_poly(pts, n=14):
    """closed Catmull-Rom through pts"""
    p = np.array(pts, np.float32)
    out = []
    for i in range(len(p)):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % len(p)], p[(i + 2) % len(p)]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def mask_of(w, h, pts, smooth=True):
    m = np.zeros((h, w), np.uint8)
    q = smooth_poly(pts) if smooth else np.array(pts, np.float32)
    cv2.fillPoly(m, [np.round(q * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    return m


def dome(mask, r, flat=0.0):
    """normal map of a puffed-up mask: height = quarter circle over the distance to the edge, capped at r"""
    d = cv2.distanceTransform((mask > 127).astype(np.uint8), cv2.DIST_L2, 5)
    t = np.clip(d / r, 0, 1)
    z = np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1)) * r * (1 - flat)
    z = cv2.GaussianBlur(z, (0, 0), max(0.8, r * 0.08))
    return normals(z), d


def normals(z):
    z = np.asarray(z, np.float32)
    gx, gy = cv2.Sobel(z, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(z, cv2.CV_32F, 0, 1, ksize=3) / 8
    n = np.dstack([-gx, -gy, np.ones_like(z)])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def light(n, l=LIGHT, amb=0.42, k=0.75):
    return amb + k * np.clip(n @ l, 0, None) ** 1.15


def noise(w, h, scale, seed, octaves=4, px=False):
    """fBm in 0..1; px=True tiles in x. scale = size of the largest blob in px"""
    r = rng(seed)
    out = np.zeros((h, w), np.float32)
    amp = tot = 0.0
    a = 1.0
    for _ in range(octaves):
        sx, sy = (scale if np.ndim(scale) else (scale, scale))
        gw, gh = max(2, int(round(w / sx))), max(2, int(np.ceil(h / sy)) + 2)
        g = r.random((gh, gw)).astype(np.float32)
        g = np.concatenate([g[:, -2:], g, g[:, :3]], 1) if px else np.pad(g, 2, mode='reflect')[2:-2]
        X, Y = np.meshgrid(np.arange(w, dtype=np.float32) * gw / w + 2, np.arange(h, dtype=np.float32) / sy + 0.5)
        out += a * cv2.remap(g, X, Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
        tot += a
        a *= 0.5
        scale = (sx / 2, sy / 2)
    return np.clip(out / tot, 0, 1)


def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2:
        t = t[:, :, None]
    return np.asarray(a, np.float32) * (1 - t) + np.asarray(b, np.float32) * t


def fur(mask, base, flow, puff, seed=1, n=9000, length=17, rim=(236, 196, 132), rim_k=0.55, dark=0.55, spill=7, width=1):
    """mask → furry RGBA. base: HxWx3 colour field; flow: (dx, dy) field or constant; light from the upper left"""
    h, w = mask.shape
    r = rng(seed)
    nrm, d = dome(mask, puff)
    lit = light(nrm)
    col = np.broadcast_to(np.asarray(base, np.float32), (h, w, 3)) * lit[:, :, None]
    edge = np.clip(1 - d / (puff * 0.35), 0, 1) * np.clip(nrm @ np.array([-0.8, -0.6, 0.0]), 0, 1)
    col = mix(col, np.array(rim, np.float32), np.clip(edge * 1.3, 0, 1) * rim_k)
    out = np.dstack([np.clip(col, 0, 255), cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 0.8)]).astype(np.float32)
    canvas = out[:, :, :3].copy()
    alpha = out[:, :, 3].copy()
    ys, xs = np.nonzero(mask > 127)
    pick = r.integers(0, len(xs), n)
    order = np.argsort(ys[pick] * 0.4 + r.random(n) * 40)
    fl = flow if callable(flow) else (lambda x, y: flow)
    for i in pick[order]:
        x, y = float(xs[i]), float(ys[i])
        dx, dy = fl(x, y)
        a = np.arctan2(dy, dx) + r.normal(0, 0.22)
        L = length * r.uniform(0.6, 1.25)
        bend = r.normal(0, 0.12)
        x1, y1 = x + np.cos(a) * L * 0.5, y + np.sin(a) * L * 0.5
        x2, y2 = x1 + np.cos(a + bend) * L * 0.5, y1 + np.sin(a + bend) * L * 0.5
        c = col[int(y), int(x)] * r.uniform(1 - 0.32 * dark, 1.18)
        pts = (np.array([[x, y], [x1, y1], [x2, y2]]) * 16).astype(np.int32)
        cv2.polylines(canvas, [pts], False, c.tolist(), width, cv2.LINE_AA, 4)
        if d[int(y), int(x)] < spill:
            cv2.polylines(alpha, [pts], False, 235, width, cv2.LINE_AA, 4)
    canvas = cv2.GaussianBlur(canvas, (0, 0), 0.6)
    res = np.dstack([np.clip(canvas, 0, 255), cv2.GaussianBlur(alpha, (0, 0), 0.5)])
    # stroke colours exist wherever alpha grew, so no fringe
    return res


def solid(mask, base, puff, gloss=0.0, tex=None, amb=0.45, k=0.75, rim=0.0, blur=0.7):
    """smooth lit material: leather, cloth, stone, wood, metal"""
    n, d = dome(mask, puff)
    if tex is not None:
        tex = np.asarray(tex, np.float32)
        n = n + np.dstack([-cv2.Sobel(tex, cv2.CV_32F, 1, 0) / 4, -cv2.Sobel(tex, cv2.CV_32F, 0, 1) / 4, np.zeros_like(tex)])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
    col = np.broadcast_to(np.asarray(base, np.float32), (*mask.shape, 3)) * light(n, amb=amb, k=k)[:, :, None]
    if gloss:
        half = LIGHT + np.array([0, 0, 1])
        half = half / np.linalg.norm(half)
        s = np.clip(n @ half, 0, 1) ** 28
        col = mix(col, (255, 255, 255), s * gloss)
    if rim:
        e = np.clip(1 - d / (puff * 0.3), 0, 1) * np.clip(n @ np.array([-0.7, -0.7, 0]), 0, 1)
        col = mix(col, (255, 226, 160), e * rim)
    return np.dstack([np.clip(col, 0, 255), cv2.GaussianBlur(mask.astype(np.float32), (0, 0), blur)]).astype(np.float32)


def resize(img, k):
    """premultiplied area resize"""
    a = img[:, :, 3:].astype(np.float32) / 255
    p = np.dstack([img[:, :, :3].astype(np.float32) * a, a])
    size = (max(1, int(round(img.shape[1] * k))), max(1, int(round(img.shape[0] * k))))
    p = cv2.resize(p, size, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    a = np.clip(p[:, :, 3:], 0, 1)
    return np.dstack([np.clip(p[:, :, :3] / np.maximum(a, 1e-4), 0, 255), a * 255]).astype(np.float32)


def warp(img, m, size):
    """premultiplied affine"""
    a = img[:, :, 3:].astype(np.float32) / 255
    p = cv2.warpAffine(np.dstack([img[:, :, :3] * a, a]).astype(np.float32), np.float32(m), size, flags=cv2.INTER_LINEAR)
    a = p[:, :, 3:]
    return np.dstack([np.clip(p[:, :, :3] / np.maximum(a, 1e-4), 0, 255), np.clip(a, 0, 1) * 255]).astype(np.float32)


def save(path, img, bg=None):
    im = np.clip(img, 0, 255)
    if bg is not None:
        a = im[:, :, 3:] / 255
        cv2.imwrite(str(path), (im[:, :, :3] * a + np.array(bg) * (1 - a))[:, :, ::-1].astype(np.uint8))
    else:
        cv2.imwrite(str(path), im[:, :, [2, 1, 0, 3]].astype(np.uint8))
