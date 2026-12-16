import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * WCAG contrast guard for the design tokens (M6, plan Phase 6).
 * Parses the oklch custom properties from src/styles.css and checks
 * the foreground/background pairs the UI actually uses, so a future
 * palette tweak cannot silently drop text below AA (4.5:1).
 */

type Oklch = { l: number; c: number; h: number };

function tokens(block: string): Map<string, Oklch> {
  const map = new Map<string, Oklch>();
  for (const match of block.matchAll(
    /--([\w-]+):\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*[\d.]+%?)?\)/g,
  )) {
    map.set(match[1], { l: Number(match[2]), c: Number(match[3]), h: Number(match[4]) });
  }
  return map;
}

function luminance({ l, c, h }: Oklch): number {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const lms = [
    l + 0.3963377774 * a + 0.2158037573 * b,
    l - 0.1055613458 * a - 0.0638541728 * b,
    l - 0.0894841775 * a - 1.291485548 * b,
  ].map((value) => value ** 3);
  const [r, g, blue] = [
    4.0767416621 * lms[0] - 3.3077115913 * lms[1] + 0.2309699292 * lms[2],
    -1.2684380046 * lms[0] + 2.6097574011 * lms[1] - 0.3413193965 * lms[2],
    -0.0041960863 * lms[0] - 0.7034186147 * lms[1] + 1.707614701 * lms[2],
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
}

function ratio(foreground: Oklch, background: Oklch): number {
  const [hi, lo] = [luminance(foreground), luminance(background)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const css = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
const light = tokens(css.slice(css.indexOf(":root {"), css.indexOf(".dark {")));
const dark = tokens(css.slice(css.indexOf(".dark {")));

const PAIRS: Array<[string, string]> = [
  ["foreground", "background"],
  ["card-foreground", "card"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["muted-foreground", "muted"],
  ["primary-foreground", "primary"],
  ["primary", "card"],
  ["destructive-foreground", "destructive"],
  ["destructive", "card"],
  ["success", "card"],
  ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"],
];

describe("design token contrast (M6)", () => {
  it.each([
    ["light", light],
    ["dark", dark],
  ])("%s theme text pairs meet WCAG AA 4.5:1", (_theme, map) => {
    for (const [foreground, background] of PAIRS) {
      const fg = map.get(foreground);
      const bg = map.get(background);
      expect(fg, foreground).toBeDefined();
      expect(bg, background).toBeDefined();
      expect(
        ratio(fg as Oklch, bg as Oklch),
        `${foreground} on ${background}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
