"""Bakes printable ASCII glyph outlines per font style into JSON for vector SVG export."""

import json
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = ROOT / "public/assets/fonts"
OUT_DIR = ROOT / "src/lib/glyph-outlines"
CHARS = [chr(code) for code in range(0x21, 0x7F)]

FONTS = {
    "berkeley": {
        "regular": ("BerkeleyMono-Variable.woff2", {"wght": 400, "wdth": 100, "slnt": 0}),
        "bold": ("BerkeleyMono-Variable.woff2", {"wght": 700, "wdth": 100, "slnt": 0}),
        "italic": ("BerkeleyMono-Variable.woff2", {"wght": 400, "wdth": 100, "slnt": -14}),
        "boldItalic": ("BerkeleyMono-Variable.woff2", {"wght": 700, "wdth": 100, "slnt": -14}),
    },
    "obel": {
        "regular": ("ObelMono-Variable.woff2", {"wght": 400}),
        "bold": ("ObelMono-Variable.woff2", {"wght": 700}),
        "italic": ("ObelMono-Italic-Variable.woff2", {"wght": 400}),
        "boldItalic": ("ObelMono-Italic-Variable.woff2", {"wght": 700}),
    },
    "departure": {
        "regular": ("DepartureMono-Regular.woff2", None),
    },
}


class PathDataPen(BasePen):
    def __init__(self, glyph_set):
        super().__init__(glyph_set)
        self.commands = []

    def _emit(self, command, *points):
        self.commands.append(command + " ".join(f"{round(x)} {round(y)}" for x, y in points))

    def _moveTo(self, point):
        self._emit("M", point)

    def _lineTo(self, point):
        self._emit("L", point)

    def _qCurveToOne(self, control, point):
        self._emit("Q", control, point)

    def _curveToOne(self, first, second, point):
        self._emit("C", first, second, point)

    def _closePath(self):
        self.commands.append("Z")


def outlines(font):
    glyph_set = font.getGlyphSet()
    cmap = font.getBestCmap()
    glyphs = {}
    for char in CHARS:
        name = cmap.get(ord(char))
        if name is None:
            continue
        pen = PathDataPen(glyph_set)
        glyph_set[name].draw(pen)
        if pen.commands:
            glyphs[char] = "".join(pen.commands)
    return glyphs


def build(name, styles):
    glyphs = {}
    for style, (file, location) in styles.items():
        font = TTFont(FONT_DIR / file)
        if location:
            font = instancer.instantiateVariableFont(font, location)
        glyphs[style] = outlines(font)
    # Metrics come from the last style built, matching previously baked output.
    result = {
        "styles": glyphs,
        "unitsPerEm": font["head"].unitsPerEm,
        "ascender": font["hhea"].ascent,
        "descender": font["hhea"].descent,
        "advance": font["hmtx"][font.getBestCmap()[ord("M")]][0],
    }
    (OUT_DIR / f"{name}.json").write_text(json.dumps(result, separators=(",", ":")))


OUT_DIR.mkdir(parents=True, exist_ok=True)
for font_name, font_styles in FONTS.items():
    build(font_name, font_styles)
