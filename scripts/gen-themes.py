#!/usr/bin/env python3
"""generate extension/src/themes.js from omarchy's themes and the wallpaper repo.

- palettes: omacom/omarchy themes/<id>/colors.toml
- wallpapers: tijnjh/omarchy-wallpapers walls/<id>/* (thumbnails in .thumbs/<id>/*.jpg)

both are pinned to the commit current at generation time, so wallpaper urls never
change under a cached copy. raw theme colours are kept for borders and fills;
colours used as text get a text-safe twin (`--fg-dim`, `--faint`, `--*-text`):
same oklch hue and chroma, lightness moved only as far as the contrast target needs.

usage: python3 scripts/gen-themes.py
"""

import json
import math
import tomllib
import urllib.request
from pathlib import Path

OMARCHY = "omacom/omarchy"
WALLPAPERS = "tijnjh/omarchy-wallpapers"
OUT = Path(__file__).resolve().parent.parent / "extension" / "src" / "themes.js"
NAMES = {"rose-pine": "Rosé Pine", "retro-82": "Retro 82"}
ANSI = ["red", "yellow", "orange", "green", "cyan", "blue", "magenta"]


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "tabmarchy-gen-themes"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return res.read()


def api(path):
    return json.loads(get(f"https://api.github.com/repos/{path}"))


# colour maths


def hex_to_rgb(h):
    h = h.lstrip("#")
    return [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]


def rgb_to_hex(c):
    return "#" + "".join(f"{round(min(max(x, 0), 1) * 255):02x}" for x in c)


def to_linear(x):
    return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4


def to_srgb(x):
    return x * 12.92 if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055


def luminance(c):
    r, g, b = map(to_linear, c)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    hi, lo = sorted([luminance(a), luminance(b)], reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def mix(a, b, share_b):
    return [x * (1 - share_b) + y * share_b for x, y in zip(a, b)]


def to_oklch(c):
    r, g, b = map(to_linear, c)
    l = math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    m = math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    s = math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return L, math.hypot(A, B), math.atan2(B, A)


def from_oklch(L, C, h):
    A, B = C * math.cos(h), C * math.sin(h)
    l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
    m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
    s = (L - 0.0894841775 * A - 1.2914855480 * B) ** 3
    return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    ]


def in_gamut(L, C, h):
    while C > 0:
        lin = from_oklch(L, C, h)
        if all(-1e-4 <= x <= 1 + 1e-4 for x in lin):
            return [to_srgb(min(max(x, 0), 1)) for x in lin]
        C -= 0.002
    return [to_srgb(min(max(x, 0), 1)) for x in from_oklch(L, 0, h)]


def legible(colour, grounds, target):
    """the colour itself when it reaches target on every ground, else the nearest lightness that does"""
    if min(contrast(colour, g) for g in grounds) >= target:
        return colour
    L, C, h = to_oklch(colour)
    lighten = sum(luminance(g) for g in grounds) / len(grounds) < 0.18
    while 0 <= L <= 1:
        L += 0.005 if lighten else -0.005
        candidate = in_gamut(L, C, h)
        if min(contrast(candidate, g) for g in grounds) >= target:
            return candidate
    return [1, 1, 1] if lighten else [0, 0, 0]


def palette(data):
    data.setdefault("orange", data["yellow"])
    c = {k: hex_to_rgb(v) for k, v in data.items() if isinstance(v, str) and v.startswith("#")}
    dark = data["mode"] == "dark"
    bg, deep = c["background"], c["dark_background"]
    text_grounds = [bg, deep, mix(bg, c["foreground"], 0.08)]

    v = {
        "--bg": bg,
        "--bg-deep": deep,
        "--surface-2": c["lighter_background"] if dark else deep,
        "--line": c["lighter_background"] if dark else c["darker_background"],
        "--line-strong": c["muted"],
        "--fg": c["foreground"],
        "--fg-bright": c["bright_foreground"],
        "--fg-dim": legible(c["dark_foreground"], text_grounds, 4.5),
        "--faint": legible(c["muted"], [bg], 2.2),
        "--accent": c["accent"],
        "--accent-text": legible(c["accent"], text_grounds, 4.5),
        "--sel": c["selection"],
    }
    for k in ANSI:
        v[f"--{k}"] = c[k]
        v[f"--{k}-text"] = legible(c[k], text_grounds, 4.5)
    return {k: rgb_to_hex(x) for k, x in v.items()}


def head(repo):
    """sha of the default branch (omarchy's is `quattro`, its `master` is stale)"""
    return api(f"{repo}/commits/{api(repo)['default_branch']}")["sha"]


def main():
    omarchy_sha = head(OMARCHY)
    walls_sha = head(WALLPAPERS)

    walls = {}
    for node in api(f"{WALLPAPERS}/git/trees/{walls_sha}?recursive=1")["tree"]:
        parts = node["path"].split("/")
        if node["type"] == "blob" and len(parts) == 3 and parts[0] == "walls":
            walls.setdefault(parts[1], []).append(parts[2])

    themes = {}
    for tid in sorted(walls):
        raw = get(f"https://raw.githubusercontent.com/{OMARCHY}/{omarchy_sha}/themes/{tid}/colors.toml")
        data = tomllib.loads(raw.decode())
        themes[tid] = {
            "name": NAMES.get(tid, " ".join(w.capitalize() for w in tid.split("-"))),
            "mode": data["mode"],
            "vars": palette(data),
        }
        walls[tid].sort()

    data = {
        "repo": f"https://raw.githubusercontent.com/{WALLPAPERS}/{walls_sha}/",
        "themes": themes,
        "walls": walls,
    }
    OUT.write_text(
        "// generated by scripts/gen-themes.py, do not edit\n"
        f"// palettes: {OMARCHY}@{omarchy_sha[:7]} (MIT), wallpapers: {WALLPAPERS}@{walls_sha[:7]}\n"
        f"globalThis.TABMARCHY = {json.dumps(data, ensure_ascii=False, indent=1)};\n"
    )
    print(f"{len(themes)} themes, {sum(map(len, walls.values()))} wallpapers -> {OUT}")


if __name__ == "__main__":
    main()
