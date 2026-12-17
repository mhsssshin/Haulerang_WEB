"""npm run fonts -- <Fredoka variable .ttf> <Jua-Regular.ttf>: subsets the two UI fonts (both SIL OFL 1.1, from the Google
Fonts repository) to the glyphs the game can show and writes src/assets/fonts/. Re-run after adding Korean text:
`npm test` fails when a locale string uses a glyph the subset lacks."""
import re
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'src' / 'assets' / 'fonts'


def write(font, chars, name):
    o = subset.Options()
    o.flavor, o.layout_features, o.hinting = 'woff2', ['kern', 'liga'], False
    s = subset.Subsetter(o)
    s.populate(text=chars)
    s.subset(font)
    subset.save_font(font, str(OUT / f'{name}.woff2'), o)
    print(name, len(chars), 'chars', f'{(OUT / f"{name}.woff2").stat().st_size / 1024:.1f} KB')
    return set(map(chr, font.getBestCmap()))


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    text = (ROOT / 'src/game/data/locales.ts').read_text(encoding='utf8')
    latin = ''.join(map(chr, range(32, 127))) + '×·—–→…’“”'
    hangul = ''.join(sorted(set(re.findall(r'[가-힣]', text))))
    f = instancer.instantiateVariableFont(TTFont(sys.argv[1]), {'wdth': 100, 'wght': 650})
    have = write(f, latin, 'latin') | write(TTFont(sys.argv[2]), hangul + '→×·—', 'ko')
    (OUT / 'glyphs.txt').write_text(''.join(sorted(have)), encoding='utf8')
    print('not covered (system font):', [c for c in latin + hangul if c not in have])
