"""Cut-outs from docs/art_reference_cover.png (the owner's key art): GrabCut inside hand-placed polygons, then a soft
matte whose edge colours come from the inside, so no sky or grass fringe survives. Returns premultiplied-free RGBA."""
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
REF = cv2.cvtColor(cv2.imread(str(ROOT / 'docs' / 'art_reference_cover.png')), cv2.COLOR_BGR2RGB)


def poly_mask(pts, shape=REF.shape[:2]):
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 255)
    return m


def decontaminate(rgb, solid):
    """colour of every pixel outside `solid` = colour of the nearest solid pixel"""
    inv = (solid == 0).astype(np.uint8)
    _, lab = cv2.distanceTransformWithLabels(inv, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(solid)
    table = np.zeros((lab.max() + 1, 3), rgb.dtype)
    table[lab[ys, xs]] = rgb[ys, xs]
    out = rgb.copy()
    m = solid == 0
    out[m] = table[lab[m]]
    return out


def cut(pts, grow=9, shrink=9, minus=None, soft=0.9, edge=1, iters=6, pad=6, exact=False):
    """polygon → RGBA. The band `grow` outside to `shrink` inside the polygon is decided by GrabCut."""
    m = poly_mask(pts)
    k = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * n + 1, 2 * n + 1))
    if exact:
        fg = m
    else:
        outer, inner = cv2.dilate(m, k(grow)), cv2.erode(m, k(shrink))
        x, y, w, h = cv2.boundingRect(outer)
        x0, y0, x1, y1 = max(0, x - 30), max(0, y - 30), min(REF.shape[1], x + w + 30), min(REF.shape[0], y + h + 30)
        g = np.full(m.shape, cv2.GC_BGD, np.uint8)
        g[outer > 0] = cv2.GC_PR_BGD
        g[m > 0] = cv2.GC_PR_FGD
        g[inner > 0] = cv2.GC_FGD
        sub = g[y0:y1, x0:x1].copy()
        cv2.grabCut(REF[y0:y1, x0:x1][:, :, ::-1].copy(), sub, None, np.zeros((1, 65)), np.zeros((1, 65)), iters, cv2.GC_INIT_WITH_MASK)
        fg = np.zeros_like(m)
        fg[y0:y1, x0:x1] = np.where((sub == 1) | (sub == 3), 255, 0)
        n, lab, st, _ = cv2.connectedComponentsWithStats(fg)
        if n > 2:
            fg = np.where(lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA]), 255, 0).astype(np.uint8)
        # fill holes
        inv = cv2.copyMakeBorder(255 - fg, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=255)
        n, lab = cv2.connectedComponents(inv)
        fg = np.where(lab[1:-1, 1:-1] == lab[0, 0], 0, 255).astype(np.uint8)
    if minus is not None:
        fg[poly_mask(minus) > 0] = 0
    solid = cv2.erode(fg, k(edge))
    rgb = decontaminate(REF, solid)
    a = cv2.GaussianBlur(fg.astype(np.float32), (0, 0), soft)
    a = np.clip((a - 70) * 255 / 185, 0, 255).astype(np.uint8)
    x, y, w, h = cv2.boundingRect((a > 0).astype(np.uint8))
    x0, y0, x1, y1 = max(0, x - pad), max(0, y - pad), min(REF.shape[1], x + w + pad), min(REF.shape[0], y + h + pad)
    return np.dstack([rgb, a])[y0:y1, x0:x1], (x0, y0)


HEAD = [(52, 403), (100, 393), (179, 396), (185, 365), (215, 341), (263, 333), (300, 335), (296, 318), (312, 314), (345, 325), (368, 308), (405, 307),
        (430, 285), (458, 262), (478, 290), (500, 371), (512, 426), (545, 440), (568, 435), (582, 455), (587, 480), (580, 520), (574, 550), (550, 585), (526, 605),
        (489, 645), (447, 677), (400, 682), (330, 688), (263, 687), (205, 675), (158, 656), (113, 608), (142, 585), (142, 563), (110, 530), (79, 471)]
GLOVE = [(484, 690), (490, 665), (545, 625), (570, 600), (592, 595), (608, 530), (611, 480), (630, 464), (652, 470), (657, 490), (657, 530), (668, 558), (735, 498),
         (757, 498), (762, 515), (750, 540), (708, 590), (790, 558), (808, 562), (812, 580), (795, 600), (730, 632), (805, 642), (816, 658), (806, 678), (735, 680),
         (768, 695), (773, 710), (757, 722), (700, 712), (655, 728), (650, 745), (625, 757), (622, 770), (575, 780), (530, 772), (500, 740)]
TAIL = [(8, 640), (60, 628), (110, 632), (150, 650), (180, 690), (195, 740), (212, 790), (232, 822), (205, 850), (168, 880), (150, 875), (110, 838), (80, 795), (50, 740), (20, 680)]
SCARF = [(188, 752), (235, 712), (262, 702), (268, 688), (330, 690), (400, 684), (447, 679), (470, 665), (490, 645), (500, 632), (508, 640), (505, 660), (470, 678), (400, 690),
         (330, 700), (275, 735), (262, 765), (248, 773), (230, 772), (232, 755)]
HERO = HEAD[:26] + [(508, 640), (545, 632), (548, 622)] + GLOVE[3:] + [(495, 790), (480, 850), (505, 890), (528, 941), (117, 941), (140, 905), (165, 880)] + [(150, 875), (110, 838),
        (80, 795), (50, 740), (20, 680), (8, 640), (60, 628), (110, 632), (140, 645), (113, 608), (142, 585), (142, 563), (110, 530), (79, 471)]
BOOMERANG = [(636, 414), (650, 400), (700, 390), (760, 380), (840, 380), (900, 392), (950, 425), (985, 470), (1004, 520), (1002, 560), (975, 610), (930, 660), (895, 676), (874, 664),
             (872, 640), (885, 590), (893, 550), (890, 510), (870, 475), (830, 450), (780, 442), (700, 437), (650, 432)]
APPLE = [(1080, 830), (1095, 790), (1115, 772), (1092, 745), (1090, 724), (1110, 723), (1140, 735), (1148, 752), (1158, 734), (1166, 740), (1160, 760), (1180, 743), (1215, 744),
         (1250, 765), (1272, 800), (1274, 840), (1258, 890), (1225, 920), (1190, 938), (1150, 930), (1110, 900), (1088, 868)]
PEAR = [(1199, 398), (1206, 370), (1210, 345), (1203, 330), (1218, 328), (1222, 329), (1226, 340), (1240, 350), (1247, 372), (1264, 390), (1265, 408), (1250, 424), (1225, 427), (1206, 416)]
GEM = [(1269, 797), (1280, 758), (1295, 737), (1340, 730), (1372, 748), (1370, 775), (1346, 836), (1300, 812)]
TITLE = [(738, 108), (760, 92), (830, 72), (870, 55), (912, 62), (925, 95), (990, 88), (1110, 80), (1118, 40), (1160, 28), (1196, 36), (1205, 75), (1290, 78), (1420, 95),
         (1500, 108), (1540, 135), (1625, 138), (1638, 160), (1630, 220), (1620, 275), (1585, 325), (1530, 334), (1480, 310), (1472, 280), (1500, 262), (1440, 252), (1330, 238),
         (1200, 240), (1080, 258), (1000, 280), (935, 290), (905, 305), (830, 328), (795, 318), (780, 270), (760, 180)]
ROCKS = [(1453, 860), (1458, 830), (1495, 800), (1535, 793), (1580, 815), (1595, 850), (1618, 870), (1610, 900), (1600, 941), (1416, 941), (1416, 905), (1432, 870)]

if __name__ == '__main__':
    import sys
    W, H = 1700, 1500
    sheet = np.full((H, W, 3), (255, 0, 200), np.uint8)
    x = y = row = 0
    for name in ('HEAD', 'GLOVE', 'TAIL', 'SCARF', 'HERO', 'BOOMERANG', 'APPLE', 'PEAR', 'GEM', 'TITLE', 'ROCKS'):
        im, at = cut(globals()[name])
        h, w = im.shape[:2]
        if x + w > W:
            x, y, row = 0, y + row, 0
        if y + h > H:
            print('overflow', name); continue
        a = im[:, :, 3:] / 255
        sheet[y:y + h, x:x + w] = sheet[y:y + h, x:x + w] * (1 - a) + im[:, :, :3] * a
        x += w; row = max(row, h)
        print(name, im.shape, at)
    cv2.imwrite(sys.argv[1], sheet[:, :, ::-1])
