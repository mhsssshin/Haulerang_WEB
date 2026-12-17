"""Pip's parts, all in reference pixels (docs/art_reference_cover.png): head with four faces, glove, tail, scarf from the
reference; body, legs and sleeve painted to match, because the reference crops them."""
import cv2
import numpy as np
import cutout as C
from fur import blank, fur, mask_of, mix, over, rng, solid, warp

GREY, CREAM, DARK = (112, 98, 93), (255, 232, 204), (62, 50, 46)
SIZE = (860, 1180)  # working canvas, reference coordinates
FEET_Y = 1128
PALM = (690, 640)
CUFF = (522, 716)
SHOULDER = (330, 752)


def place(part):
    img, (x, y) = part
    c = blank(*SIZE)
    return over(c, img.astype(np.float32), x, y)


def head_parts():
    return C.cut(C.HEAD)


def _strokes(img, region, colour, n, seed, flow, L=10):
    r = rng(seed)
    ys, xs = np.nonzero(region)
    for i in r.integers(0, len(xs), n):
        x, y = xs[i], ys[i]
        a = np.arctan2(*flow(x, y)[::-1]) + r.normal(0, 0.25)
        c = np.array(colour(x, y)) * r.uniform(0.88, 1.1)
        p = np.array([[x, y], [x + np.cos(a) * L, y + np.sin(a) * L]]) * 16
        cv2.polylines(img, [p.astype(np.int32)], False, np.clip(c, 0, 255).tolist(), 1, cv2.LINE_AA, 4)


def close_mouth(full, sad=False):
    """paint the open mouth shut: cream fur over it, then a lip line"""
    rgb = full[:, :, :3].copy()
    hole = C.poly_mask([(350, 574), (366, 600), (400, 610), (440, 598), (464, 576), (476, 578), (466, 634), (452, 662), (420, 670), (384, 648), (360, 606)], rgb.shape[:2])
    fill = cv2.inpaint(np.clip(rgb, 0, 255).astype(np.uint8), cv2.dilate(hole, np.ones((5, 5), np.uint8)), 9, cv2.INPAINT_TELEA).astype(np.float32)
    ys = np.arange(rgb.shape[0], dtype=np.float32)[:, None]
    chin = mix(np.array((226, 204, 184), np.float32), np.array((206, 178, 154), np.float32), np.broadcast_to(np.clip((ys - 600) / 80, 0, 1), hole.shape))
    m = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 4) / 255
    rgb = mix(rgb, fill * 0.35 + chin * 0.65, np.clip(m * 1.6, 0, 1))
    rgb0 = rgb.copy()
    _strokes(rgb, hole > 0, lambda x, y: chin[y, min(x, chin.shape[1] - 1)], 900, 5, lambda x, y: ((x - 420) * 0.02, 1), 9)
    rgb = mix(rgb0, cv2.GaussianBlur(rgb, (0, 0), 0.8), 0.55)
    # soft shade under the muzzle, then the lip line
    if sad:
        line = np.array([(374, 618), (392, 604), (418, 599), (444, 602), (460, 611)], np.float32)
    else:
        line = np.array([(350, 574), (360, 596), (382, 613), (410, 612), (433, 598), (452, 598), (466, 588), (474, 570)], np.float32)
    t = np.linspace(0, 1, len(line))
    tt = np.linspace(0, 1, 60)
    k = min(3, len(line) - 1)
    q = np.stack([np.polyval(np.polyfit(t, line[:, i], 5 if len(line) > 6 else k), tt) for i in (0, 1)], 1)
    sh = np.zeros(rgb.shape[:2], np.float32)
    cv2.polylines(sh, [((q + (0, 7)) * 16).astype(np.int32)], False, 1.0, 9, cv2.LINE_AA, 4)
    rgb = mix(rgb, (150, 118, 100), cv2.GaussianBlur(sh, (0, 0), 5) * 0.55)
    ln = np.zeros(rgb.shape[:2], np.float32)
    cv2.polylines(ln, [(q * 16).astype(np.int32)], False, 1.0, 5, cv2.LINE_AA, 4)
    rgb = mix(rgb, (48, 24, 22), ln)
    return np.dstack([rgb, full[:, :, 3]])


EYES = [((323, 522), (44, 45), -14), ((460, 478), (34, 40), -14)]


def lids(full, cover):
    """cover 0..1: share of each eye hidden by the upper lid; 1 = closed with a happy curve"""
    img = full[:, :, :3].copy()
    h, w = img.shape[:2]
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    for (cx, cy), (rx, ry), tilt in EYES:
        a = np.radians(tilt)
        u, v = (X - cx) * np.cos(a) + (Y - cy) * np.sin(a), -(X - cx) * np.sin(a) + (Y - cy) * np.cos(a)
        e = (u / (rx + 3)) ** 2 + (v / (ry + 3)) ** 2
        inside = np.clip((1 - e) * 12, 0, 1)
        cut = -ry + 2 * ry * cover + (8 * (1 - (u / rx) ** 2) if cover < 1 else 0)
        lid = inside * np.clip((cut - v) / 1.5, 0, 1) if cover < 1 else inside
        shade = np.clip(1.25 - (v + ry) / (2.4 * ry), 0.6, 1.3)
        skin = np.array((58, 46, 43), np.float32)[None, None] * shade[:, :, None]
        img = mix(img, skin, lid)
        _strokes(img, lid > 0.9, lambda x, y: np.array((62, 50, 47)) * float(shade[y, x]), 260, int(cx), lambda x, y: (0.4, -0.5), 8)
        edge = np.abs(v - (cut if cover < 1 else 10 - 22 * (1 - (u / rx) ** 2)))
        ln = np.clip((4.2 - edge) / 1.6, 0, 1) * np.clip((1 - (u / (rx + 2)) ** 2) * 8, 0, 1)
        img = mix(img, (14, 10, 12), ln)
    return np.dstack([img, full[:, :, 3]])


def heads():
    full = place(head_parts())
    smile = close_mouth(full)
    return {'open': full, 'smile': smile, 'blink': lids(smile, 1.0), 'sad': lids(close_mouth(full, True), 0.42)}


def tail():
    return place(C.cut(C.TAIL))


def glove():
    img = place(C.cut(C.GLOVE, minus=[(470, 640), (540, 622), (560, 640), (500, 668)]))
    # clear a sliver of sky caught between the cuff and the strap
    r, g, b = (img[:, :, i] for i in range(3))
    sky = (b > r + 10) & (b > 90)
    img[cv2.dilate(sky.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0, 3] = 0
    return img


def sleeve():
    """a straight furry forearm, 220 x 96, pivot at the shoulder end; the renderer stretches it to the cuff"""
    w, h = 250, 116
    m = mask_of(w, h, [(14, 34), (60, 14), (130, 16), (200, 22), (238, 30), (240, 84), (200, 94), (130, 102), (60, 104), (16, 84), (6, 60)])
    Y = np.mgrid[0:h, 0:w][0].astype(np.float32)
    return fur(m, mix(np.array(GREY, np.float32) * 1.04, np.array(GREY, np.float32) * 0.72, np.clip((Y - 30) / 60, 0, 1)), (1, 0.12), 46, 3, 5200, 17, rim_k=0.35)


def body():
    W, H = SIZE
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    c = blank(W, H)
    foot = lambda x, seed: fur(mask_of(W, H, [(x - 62, 1112), (x - 56, 1080), (x - 20, 1062), (x + 36, 1066), (x + 78, 1086), (x + 90, 1110), (x + 60, 1124), (x - 30, 1126)]), DARK, (1, 0.15), 34, seed, 2600, 12, rim_k=0.3)
    leg = lambda x, seed, k: fur(mask_of(W, H, [(x - 78, 960), (x - 40, 915), (x + 30, 915), (x + 66, 965), (x + 58, 1040), (x + 40, 1094), (x - 34, 1096), (x - 66, 1040)]), np.array(GREY) * k, lambda px, py: (0.12, 1), 62, seed, 5200, 18)
    over(c, foot(452, 21)); over(c, leg(438, 22, 0.8))
    # torso with the cream front
    tor = [(268, 716), (330, 690), (430, 690), (484, 722), (506, 800), (520, 880), (520, 960), (486, 1026), (400, 1050), (290, 1046), (206, 1012), (176, 940), (190, 860), (226, 780)]
    belly = np.clip(1.25 - (((X - 428 + (Y - 860) * 0.12) / 92) ** 2 + ((Y - 872) / 168) ** 2), 0, 1)
    belly = np.clip(cv2.GaussianBlur(belly * 2.2, (0, 0), 5), 0, 1)
    base = mix(np.broadcast_to(np.float32(GREY), (H, W, 3)), np.float32(CREAM), belly)
    over(c, fur(mask_of(W, H, tor), base, lambda x, y: ((x - 360) * 0.0035, 1), 130, 23, 26000, 19))
    # far arm, relaxed along the side
    over(c, fur(mask_of(W, H, [(462, 742), (500, 748), (530, 800), (546, 866), (540, 900), (512, 906), (494, 880), (478, 820)]), np.array(GREY) * 0.86, (0.25, 1), 34, 24, 3200, 15))
    over(c, fur(mask_of(W, H, [(506, 878), (542, 872), (560, 900), (552, 930), (526, 938), (504, 918)]), DARK, (0.2, 1), 26, 25, 1200, 11))
    over(c, leg(262, 26, 1.0)); over(c, foot(282, 27))
    # neck shade, then the scarf band; the knot and its tails come from the reference
    sh = np.clip(1 - np.abs(Y - 738) / 46, 0, 1) * np.clip((X - 250) / 40, 0, 1) * np.clip((500 - X) / 30, 0, 1)
    c[:, :, :3] = mix(c[:, :, :3], (40, 26, 24), cv2.GaussianBlur(sh.astype(np.float32), (0, 0), 8) * 0.55)
    folds = np.sin(X * 0.018 + Y * 0.17 + np.sin(X * 0.03) * 0.8) * 3.2
    over(c, solid(mask_of(W, H, [(258, 690), (330, 676), (430, 668), (496, 640), (506, 664), (488, 700), (430, 720), (340, 726), (268, 726)]), (214, 88, 24), 22, 0.08, folds.astype(np.float32), rim=0.4))
    over(c, place(C.cut(C.SCARF)))
    return c


def parts():
    return {'tail': tail(), 'body': body(), 'glove': glove(), 'sleeve': sleeve(), **{'head_' + k: v for k, v in heads().items()}}


def compose(p, face='smile', glove_at=PALM, rot=0.0, lean=0.0):
    """same maths as src/render/ThrowerRenderer.ts, used for previews and covers"""
    W, H = SIZE
    c = blank(W, H)
    over(c, p['tail']); over(c, p['body'])
    over(c, p['head_' + face])
    s, k = np.sin(rot), np.cos(rot)
    vx, vy = CUFF[0] - PALM[0], CUFF[1] - PALM[1]
    wx, wy = glove_at[0] + vx * k - vy * s, glove_at[1] + vx * s + vy * k
    ax, ay = wx - SHOULDER[0], wy - SHOULDER[1]
    L, a = np.hypot(ax, ay) + 26, np.arctan2(ay, ax)
    sx = L / 214
    ca, sa = np.cos(a), np.sin(a)
    m = [[ca * sx, -sa, SHOULDER[0] - (24 * sx * ca - 59 * sa)], [sa * sx, ca, SHOULDER[1] - (24 * sx * sa + 59 * ca)]]
    over(c, warp(p['sleeve'], m, (W, H)))
    g = [[k, -s, glove_at[0] - (PALM[0] * k - PALM[1] * s)], [s, k, glove_at[1] - (PALM[0] * s + PALM[1] * k)]]
    over(c, warp(p['glove'], g, (W, H)))
    return c


if __name__ == '__main__':
    import sys
    from fur import save
    p = parts()
    row = [compose(p, 'smile'), compose(p, 'blink', (140 + 100, 800), np.radians(-100)), compose(p, 'open', (740, 600), -0.1), compose(p, 'sad', (620, 900), 0.9)]
    save(sys.argv[1], np.concatenate(row, 1)[250:], (120, 190, 235))
