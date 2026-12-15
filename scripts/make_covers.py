# npm run covers (step 2 of 2, after scripts/record_store.mjs --covers): composes the three store covers from real
# in-game renders (store_assets/src/scene_*.png) and the title in Fredoka Bold (OFL, store_assets/src/OFL.txt).
# Title only: no borders, icons or other text (docs.crazygames.com/requirements/game-covers, STORE_ASSETS_PLAN §2).
# Also writes the 1080x1620 portrait still used as the portrait video's first frame.
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'store_assets' / 'src'
OUT = ROOT / 'store_assets'
FONT = SRC / 'fredoka-700.woff'
TITLE = 'Haulerang'  # src/config.ts GAME_TITLE (checked by scripts/check_store.mjs)


def title_layer(size, text, px, centre, tilt=-4.0):
    """the title lock-up: cream fill with a warm lower half, thick brown outline, soft drop shadow; rotated slightly"""
    font = ImageFont.truetype(str(FONT), px)
    stroke = max(6, px // 11)
    bbox = font.getbbox(text, stroke_width=stroke)
    w, h = bbox[2] - bbox[0] + 40, bbox[3] - bbox[1] + 40
    ox, oy = 20 - bbox[0], 20 - bbox[1]
    # shadow
    shadow = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).text((ox, oy + px // 14), text, font=font, fill=(40, 20, 10, 150), stroke_width=stroke, stroke_fill=(40, 20, 10, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(px // 18))
    # outline + fill
    body = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(body).text((ox, oy), text, font=font, fill=(255, 248, 226, 255), stroke_width=stroke, stroke_fill=(92, 44, 18, 255))
    # warm gradient on the letter fill only (mask = fill without stroke)
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).text((ox, oy), text, font=font, fill=255)
    grad = Image.new('RGBA', (w, h))
    top, bottom = (255, 246, 214), (255, 190, 64)
    gd = ImageDraw.Draw(grad)
    for y in range(h):
        k = min(1.0, max(0.0, (y - h * 0.35) / (h * 0.45)))
        gd.line([(0, y), (w, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * k) for i in range(3)) + (255,))
    body.paste(grad, (0, 0), mask)
    # glossy highlight stripe on the upper letters
    hi = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(hi).rectangle([0, int(h * 0.18), w, int(h * 0.34)], fill=(255, 255, 255, 70))
    body.paste(Image.alpha_composite(body, hi), (0, 0), mask)
    lock = Image.alpha_composite(shadow, body).rotate(tilt, resample=Image.BICUBIC, expand=True)
    layer = Image.new('RGBA', size, (0, 0, 0, 0))
    layer.paste(lock, (int(centre[0] - lock.width / 2), int(centre[1] - lock.height / 2)), lock)
    return layer


def vignette(img, strength=0.35):
    w, h = img.size
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).ellipse([-w * 0.25, -h * 0.25, w * 1.25, h * 1.25], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(min(w, h) // 6))
    dark = Image.new('RGBA', (w, h), (30, 20, 40, int(255 * strength)))
    out = img.copy()
    out.paste(dark, (0, 0), Image.eval(m, lambda v: 255 - v))
    return out


def cover(scene_name, size, title_px, title_centre, out_name, crop=None, tilt=-4.0):
    scene = Image.open(SRC / scene_name).convert('RGBA')
    if crop:
        scene = scene.crop(crop)
    if scene.size != size:
        # fill (cover-fit) then centre-crop: never letterboxed
        k = max(size[0] / scene.width, size[1] / scene.height)
        scene = scene.resize((round(scene.width * k), round(scene.height * k)), Image.LANCZOS)
        x0, y0 = (scene.width - size[0]) // 2, (scene.height - size[1]) // 2
        scene = scene.crop((x0, y0, x0 + size[0], y0 + size[1]))
    img = vignette(scene, 0.28)
    img = Image.alpha_composite(img, title_layer(size, TITLE, title_px, title_centre, tilt))
    img.convert('RGB').save(OUT / out_name, optimize=True)
    return img


def main():
    OUT.mkdir(exist_ok=True)
    cover('scene_landscape.png', (1920, 1080), 250, (1260, 250), 'cover_landscape_1920x1080.png')
    cover('scene_portrait.png', (800, 1200), 150, (400, 210), 'cover_portrait_800x1200.png')
    cover('scene_square.png', (800, 800), 150, (400, 150), 'cover_square_800x800.png')
    # portrait video first frame (1080x1620 = the portrait cover at video resolution)
    cover('scene_portrait.png', (1080, 1620), 202, (540, 284), 'src/cover_portrait_1080x1620.png')
    print('covers OK: ' + ', '.join(p.name for p in sorted(OUT.glob('cover_*.png'))))


if __name__ == '__main__':
    sys.exit(main())
