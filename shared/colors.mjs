// The colour vocabulary, and the one function that names a colour.
//
// Pure, with no imports, so the browser bundle and the Node scripts load the same
// file: a colour the item panel calls "navy" is the colour the outfit suggester,
// the preferences and the declutter listing call "navy". scripts/style-rules.mjs
// builds its colour-harmony judgment on top of it and re-exports the vocabulary
// for the callers that already import it from there.

// Neutrals combine reliably with anything and don't count toward the colour budget;
// chromatic colours sit on the 0-360° colour wheel and do.
export const COLOR_TABLE = {
  black: { neutral: true, hue: null },
  white: { neutral: true, hue: null },
  grey: { neutral: true, hue: null },
  charcoal: { neutral: true, hue: null },
  navy: { neutral: true, hue: null },
  brown: { neutral: true, hue: null },
  tan: { neutral: true, hue: null },
  beige: { neutral: true, hue: null },
  cream: { neutral: true, hue: null },
  taupe: { neutral: true, hue: null },
  khaki: { neutral: true, hue: null },
  red: { neutral: false, hue: 0 },
  burgundy: { neutral: false, hue: 350 },
  orange: { neutral: false, hue: 30 },
  rust: { neutral: false, hue: 20 },
  yellow: { neutral: false, hue: 55 },
  olive: { neutral: false, hue: 70 },
  green: { neutral: false, hue: 120 },
  teal: { neutral: false, hue: 175 },
  blue: { neutral: false, hue: 220 },
  "sky-blue": { neutral: false, hue: 200 },
  purple: { neutral: false, hue: 275 },
  pink: { neutral: false, hue: 330 },
};

export const COLOR_NAMES = Object.keys(COLOR_TABLE);

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** "#ABC", "abc", " #aabbcc " → "#aabbcc"; anything else → null. */
export function normalizeHex(value) {
  if (typeof value !== "string") return null;
  const match = HEX.exec(value.trim());
  if (!match) return null;
  const digits = match[1].toLowerCase();
  return `#${digits.length === 3 ? [...digits].map((digit) => digit + digit).join("") : digits}`;
}

export function hexToHsl(hex) {
  // A short hex is expanded; anything unreadable keeps its old NaN reading, which
  // classifyColor's callers on the server have always guarded against themselves.
  const clean = (normalizeHex(hex) || String(hex || "")).replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  // Chroma (0-1): the raw spread between the strongest and weakest channel.
  // Stable across the whole lightness range, unlike HSL saturation below.
  const chroma = max - min;
  // HSL saturation divides by (1 - |2L-1|), which shrinks toward zero as
  // lightness approaches 0 or 1 — so tiny RGB noise in near-white/near-black
  // colors gets amplified into a large, meaningless saturation reading (a
  // near-white fabric can compute north of 20% "saturated"). Only used below
  // for hue-band decisions in the middle of the lightness range, never for
  // the neutral/chromatic call itself — chroma owns that.
  const s = chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (chroma !== 0) {
    if (max === r) h = 60 * (((g - b) / chroma) % 6);
    else if (max === g) h = 60 * ((b - r) / chroma + 2);
    else h = 60 * ((r - g) / chroma + 4);
  }
  if (h < 0) h += 360;
  return { h, s, l, chroma };
}

export function hueDistance(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function nearestChromaticName(hue) {
  let best = null;
  let bestDist = Infinity;
  for (const [name, entry] of Object.entries(COLOR_TABLE)) {
    if (entry.neutral) continue;
    const dist = hueDistance(hue, entry.hue);
    if (dist < bestDist) { bestDist = dist; best = name; }
  }
  return best;
}

// Classifies a wardrobe item's hex color into the same vocabulary the vision
// perception step uses, applying the neutral overrides real style guides use
// (a saturated dark blue reads as "navy," a muted warm hue reads as brown/
// tan/beige) — this is the exact override that was missing from
// suggestions-api.mjs's old hue-only check, which is what let it misclassify
// navy/brown as clashing.
export function classifyColor(hex) {
  const { h, s, l, chroma } = hexToHsl(hex);
  if (chroma < 0.07) {
    const name = l < 0.15 ? "black" : l > 0.9 ? "white" : "grey";
    return { name, neutral: true, hue: null };
  }
  let name = nearestChromaticName(h);
  if ((name === "blue" || name === "sky-blue") && l <= 0.32) {
    name = "navy";
  } else if ((name === "orange" || name === "rust" || name === "yellow") && h >= 15 && h <= 60 && s <= 0.6) {
    // One continuous warm-neutral band across the orange->yellow hue range
    // (brown/tan/beige are the same underlying earth tone at different
    // lightness) instead of two disconnected pockets with an arbitrary
    // cliff between them — that gap was exactly why a plain khaki ("corduroy
    // trousers", l=0.56) fell through as raw chromatic "orange".
    name = l <= 0.4 ? "brown" : l <= 0.62 ? "tan" : "beige";
  }
  const entry = COLOR_TABLE[name];
  return { name, neutral: entry.neutral, hue: entry.hue };
}

/**
 * The name of a colour, as people read it: "navy", "sky blue". The one function the
 * app uses wherever it prints a colour, so no screen shows a raw hex as a name and no
 * two screens disagree.
 *
 * Takes a hex ("#1f2a44", "#abc") or a list of them (primary first); a list becomes
 * "cream and navy", with repeats and unreadable entries left out. Returns null when
 * nothing in it can be named, so the caller decides what an unnamed colour says.
 * `capitalize` starts the result with a capital, for a label standing on its own.
 */
export function colorName(hexOrList, { capitalize = false } = {}) {
  const names = [];
  for (const value of Array.isArray(hexOrList) ? hexOrList : [hexOrList]) {
    const hex = normalizeHex(value);
    if (!hex) continue;
    const name = classifyColor(hex).name.replace("-", " ");
    if (!names.includes(name)) names.push(name);
  }
  if (!names.length) return null;
  const text = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return capitalize ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}
