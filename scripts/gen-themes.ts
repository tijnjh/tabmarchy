#!/usr/bin/env node
// generate extension/src/themes.js from omarchy's themes and the wallpaper repo.
//
// - palettes: omacom/omarchy themes/<id>/colors.toml
// - wallpapers: tijnjh/omarchy-wallpapers walls/<id>/* (thumbnails in .thumbs/<id>/*.jpg)
//
// both are pinned to the commit current at generation time, so wallpaper urls never
// change under a cached copy. raw theme colours are kept for borders and fills;
// colours used as text get a text-safe twin (`--fg-dim`, `--faint`, `--*-text`):
// same oklch hue and chroma, lightness moved only as far as the contrast target needs.
//
// usage: node scripts/gen-themes.ts

import { writeFileSync } from "node:fs";
import { join } from "node:path";

type Rgb = [number, number, number];

const OMARCHY = "omacom/omarchy";
const WALLPAPERS = "tijnjh/omarchy-wallpapers";
const OUT = join(import.meta.dirname, "..", "extension", "src", "themes.js");
const NAMES: Record<string, string> = { "rose-pine": "Rosé Pine", "retro-82": "Retro 82" };
const ANSI = ["red", "yellow", "orange", "green", "cyan", "blue", "magenta"];

async function get(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "tabmarchy-gen-themes" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}`);
  return res.text();
}

async function api(path: string): Promise<any> {
  return JSON.parse(await get(`https://api.github.com/repos/${path}`));
}

/** only what colors.toml uses: flat `key = "string"` pairs and comments */
function parseToml(text: string): Record<string, string> {
  const data: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const match = line.match(/^\s*([\w-]+)\s*=\s*"([^"]*)"\s*(#.*)?$/);
    if (match) data[match[1]] = match[2];
    else if (line.trim() && !line.trim().startsWith("#")) throw new Error(`unsupported toml: ${line}`);
  }
  return data;
}

// colour maths

function hexToRgb(h: string): Rgb {
  h = h.replace(/^#/, "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
}

function rgbToHex(c: Rgb): string {
  return "#" + c.map((x) => Math.round(Math.min(Math.max(x, 0), 1) * 255).toString(16).padStart(2, "0")).join("");
}

function toLinear(x: number): number {
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

function toSrgb(x: number): number {
  return x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
}

function luminance(c: Rgb): number {
  const [r, g, b] = c.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function mix(a: Rgb, b: Rgb, shareB: number): Rgb {
  return a.map((x, i) => x * (1 - shareB) + b[i] * shareB) as Rgb;
}

function toOklch(c: Rgb): [number, number, number] {
  const [r, g, b] = c.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}

function fromOklch(L: number, C: number, h: number): Rgb {
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.2914855480 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

function inGamut(L: number, C: number, h: number): Rgb {
  const clamp = (lin: Rgb) => lin.map((x) => toSrgb(Math.min(Math.max(x, 0), 1))) as Rgb;
  while (C > 0) {
    const lin = fromOklch(L, C, h);
    if (lin.every((x) => x >= -1e-4 && x <= 1 + 1e-4)) return clamp(lin);
    C -= 0.002;
  }
  return clamp(fromOklch(L, 0, h));
}

/** the colour itself when it reaches target on every ground, else the nearest lightness that does */
function legible(colour: Rgb, grounds: Rgb[], target: number): Rgb {
  const reaches = (c: Rgb) => Math.min(...grounds.map((g) => contrast(c, g))) >= target;
  if (reaches(colour)) return colour;
  let [L, C, h] = toOklch(colour);
  const lighten = grounds.reduce((sum, g) => sum + luminance(g), 0) / grounds.length < 0.18;
  while (L >= 0 && L <= 1) {
    L += lighten ? 0.005 : -0.005;
    const candidate = inGamut(L, C, h);
    if (reaches(candidate)) return candidate;
  }
  return lighten ? [1, 1, 1] : [0, 0, 0];
}

function palette(data: Record<string, string>): Record<string, string> {
  data.orange ??= data.yellow;
  const c: Record<string, Rgb> = {};
  for (const [k, v] of Object.entries(data)) if (v.startsWith("#")) c[k] = hexToRgb(v);
  const dark = data.mode === "dark";
  const bg = c.background;
  const deep = c.dark_background;
  const textGrounds = [bg, deep, mix(bg, c.foreground, 0.08)];

  const v: Record<string, Rgb> = {
    "--bg": bg,
    "--bg-deep": deep,
    "--surface-2": dark ? c.lighter_background : deep,
    "--line": dark ? c.lighter_background : c.darker_background,
    "--line-strong": c.muted,
    "--fg": c.foreground,
    "--fg-bright": c.bright_foreground,
    "--fg-dim": legible(c.dark_foreground, textGrounds, 4.5),
    "--faint": legible(c.muted, [bg], 2.2),
    "--accent": c.accent,
    "--accent-text": legible(c.accent, textGrounds, 4.5),
    "--sel": c.selection,
  };
  for (const k of ANSI) {
    v[`--${k}`] = c[k];
    v[`--${k}-text`] = legible(c[k], textGrounds, 4.5);
  }
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rgbToHex(x)]));
}

/** sha of the default branch (omarchy's is `quattro`, its `master` is stale) */
async function head(repo: string): Promise<string> {
  const { default_branch } = await api(repo);
  return (await api(`${repo}/commits/${default_branch}`)).sha;
}

const capitalize = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

const [omarchySha, wallsSha] = await Promise.all([head(OMARCHY), head(WALLPAPERS)]);

const walls: Record<string, string[]> = {};
for (const node of (await api(`${WALLPAPERS}/git/trees/${wallsSha}?recursive=1`)).tree) {
  const parts = node.path.split("/");
  if (node.type === "blob" && parts.length === 3 && parts[0] === "walls") (walls[parts[1]] ??= []).push(parts[2]);
}

const themes: Record<string, { name: string; mode: string; vars: Record<string, string> }> = {};
for (const tid of Object.keys(walls).sort()) {
  const data = parseToml(await get(`https://raw.githubusercontent.com/${OMARCHY}/${omarchySha}/themes/${tid}/colors.toml`));
  if (!data.mode) throw new Error(`${tid}: colors.toml has no mode`);
  themes[tid] = {
    name: NAMES[tid] ?? tid.split("-").map(capitalize).join(" "),
    mode: data.mode,
    vars: palette(data),
  };
  walls[tid].sort();
}

const out = {
  repo: `https://raw.githubusercontent.com/${WALLPAPERS}/${wallsSha}/`,
  themes,
  walls,
};
writeFileSync(
  OUT,
  "// generated by scripts/gen-themes.ts, do not edit\n" +
    `// palettes: ${OMARCHY}@${omarchySha.slice(0, 7)} (MIT), wallpapers: ${WALLPAPERS}@${wallsSha.slice(0, 7)}\n` +
    `globalThis.TABMARCHY = ${JSON.stringify(out, null, 1)};\n`,
);
console.log(`${Object.keys(themes).length} themes, ${Object.values(walls).flat().length} wallpapers -> ${OUT}`);
