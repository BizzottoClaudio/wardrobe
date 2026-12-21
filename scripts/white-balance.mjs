import sharp from "sharp";

/**
 * White balance against a sheet of white paper held in the frame.
 *
 * The sheet is found locally, with no model call: a bright, flat, evenly tinted
 * region whose outline is close to a rectangle. It is held in a hand, so the
 * outline is allowed a bite out of it (fingers) and a side cut by the frame.
 * "White" cannot be the search criterion, because under the colour cast this is
 * meant to remove the sheet is not neutral.
 */

const ANALYSIS_SIZE = 512;
// Sensor noise breaks a flat sheet into specks; this smooths it out before the search.
const ANALYSIS_BLUR = 1.5;
const BRIGHTNESS_LEVELS = [0.2, 0.32, 0.45, 0.6, 0.75, 0.88];
const LUMA = [0.2126, 0.7152, 0.0722];
const SIDES = new Set(["right", "left", "any"]);

const MIN_AREA_SHARE = 0.0015;
const MAX_AREA_SHARE = 0.3;
const MIN_SIDE_SHARE = 0.85;
const MIN_RECT_FIT = 0.86;
const MIN_SOLIDITY = 0.75;
const MAX_ASPECT = 3.2;
const MAX_CHROMA_SPREAD = 0.035;
// Window light on one side and a lamp on the other tint a real sheet unevenly,
// so an uneven tint only counts a little against an otherwise good rectangle.
const CHROMA_SPREAD_WEIGHT = 0.3;
const CUT_BY_FRAME_WEIGHT = 0.85;
const MIN_PAPERNESS = 0.35;
const MIN_SCORE = 0.5;
const WHOLE_SHEET_SCORE = 0.85;
const EDGE_LUMA_STEP = 0.08;
const EDGE_CHROMA_STEP = 0.02;
const CLIPPED_LEVEL = 250;
const HIGHLIGHT_START = 245;
const MAX_CLIPPED_SHARE = 0.25;
const MIN_REFERENCE_LUMA = 0.03;
const MAX_GAIN_RATIO = 3;

const SRGB_TO_LINEAR = Float32Array.from({ length: 256 }, (_, value) => {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
});

function linearToSrgb8(value) {
  const channel = Math.min(1, Math.max(0, value));
  return Math.round(255 * (channel <= 0.0031308 ? channel * 12.92 : (1.055 * (channel ** (1 / 2.4))) - 0.055));
}

function luminance([r, g, b]) {
  return (LUMA[0] * r) + (LUMA[1] * g) + (LUMA[2] * b);
}

function convexHull(points) {
  const sorted = [...points].sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  if (sorted.length < 3) return sorted;
  const cross = (o, a, b) => ((a[0] - o[0]) * (b[1] - o[1])) - ((a[1] - o[1]) * (b[0] - o[0]));
  const half = (ordered) => {
    const chain = [];
    for (const point of ordered) {
      while (chain.length >= 2 && cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 0) chain.pop();
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  return half(sorted).concat(half(sorted.reverse()));
}

function polygonArea(points) {
  let twice = 0;
  for (let index = 0; index < points.length; index += 1) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[(index + 1) % points.length];
    twice += (x1 * y2) - (x2 * y1);
  }
  return Math.abs(twice) / 2;
}

function polygonPerimeter(points) {
  let total = 0;
  for (let index = 0; index < points.length; index += 1) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[(index + 1) % points.length];
    total += Math.hypot(x2 - x1, y2 - y1);
  }
  return total;
}

// The smallest enclosing rectangle always shares a side with the hull.
function minAreaRect(hull) {
  let best = null;
  for (let index = 0; index < hull.length; index += 1) {
    const [x1, y1] = hull[index];
    const [x2, y2] = hull[(index + 1) % hull.length];
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (!length) continue;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    let minU = Infinity; let maxU = -Infinity; let minV = Infinity; let maxV = -Infinity;
    for (const [px, py] of hull) {
      const u = (px * ux) + (py * uy);
      const v = (py * ux) - (px * uy);
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const area = (maxU - minU) * (maxV - minV);
    if (best && area >= best.area) continue;
    best = {
      area,
      long: Math.max(maxU - minU, maxV - minV),
      short: Math.min(maxU - minU, maxV - minV),
      corners: [[minU, minV], [maxU, minV], [maxU, maxV], [minU, maxV]].map(([u, v]) => [(u * ux) - (v * uy), (u * uy) + (v * ux)]),
    };
  }
  return best;
}

function percentile(values, share) {
  const bins = new Uint32Array(1024);
  for (const value of values) bins[Math.min(1023, Math.floor(value * 1023))] += 1;
  let remaining = values.length * (1 - share);
  for (let bin = 1023; bin >= 0; bin -= 1) {
    remaining -= bins[bin];
    if (remaining <= 0) return bin / 1023;
  }
  return 0;
}

function median(values) {
  const sorted = Uint8Array.from(values).sort();
  return sorted[Math.floor(sorted.length / 2)];
}

async function analysisPixels(bytes) {
  const { data, info } = await sharp(bytes)
    .toColourspace("srgb")
    .removeAlpha()
    .resize({ width: ANALYSIS_SIZE, height: ANALYSIS_SIZE, fit: "inside", withoutEnlargement: true })
    .blur(ANALYSIS_BLUR)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

function describeComponent({ pixels, labels, id, width, height, linear, chromaR, chromaB, brightestChannels, side }) {
  const total = width * height;
  const area = pixels.length;
  if (area < total * MIN_AREA_SHARE || area > total * MAX_AREA_SHARE) return null;

  let onSide = 0;
  const light = [0, 0, 0];
  let sumR = 0; let sumB = 0; let sumRR = 0; let sumBB = 0;
  const touched = new Set();
  const outline = [];
  for (const index of pixels) {
    const x = index % width;
    const y = (index - x) / width;
    if (side === "any" || (side === "right" ? x >= width / 2 : x < width / 2)) onSide += 1;
    for (let channel = 0; channel < 3; channel += 1) light[channel] += linear[channel][index];
    sumR += chromaR[index]; sumRR += chromaR[index] ** 2;
    sumB += chromaB[index]; sumBB += chromaB[index] ** 2;
    if (x === 0) touched.add("left");
    if (x === width - 1) touched.add("right");
    if (y === 0) touched.add("top");
    if (y === height - 1) touched.add("bottom");
    const inside = x > 0 && x < width - 1 && y > 0 && y < height - 1
      && labels[index - 1] === id && labels[index + 1] === id && labels[index - width] === id && labels[index + width] === id;
    if (!inside) outline.push([x, y]);
  }
  if (onSide / area < MIN_SIDE_SHARE) return null;
  // A sheet in a hand can be cut by one side of the frame; a wall is cut by several.
  if (touched.size > 1) return null;

  const chromaSpread = Math.sqrt(Math.max(0, (sumRR / area) - ((sumR / area) ** 2)) + Math.max(0, (sumBB / area) - ((sumB / area) ** 2)));
  if (chromaSpread > MAX_CHROMA_SPREAD) return null;

  const hull = convexHull(outline);
  if (hull.length < 3) return null;
  const rect = minAreaRect(hull);
  if (!rect || rect.short < 4 || rect.long / rect.short > MAX_ASPECT) return null;
  const hullArea = polygonArea(hull);
  // Hull and rectangle are both measured between pixel centres, so their ratio
  // is unbiased; the pixel count is not, hence the half-pixel rim added back.
  const rectFit = hullArea / rect.area;
  const solidity = Math.min(1, area / (hullArea + (polygonPerimeter(hull) / 2) + 1));
  if (rectFit < MIN_RECT_FIT || solidity < MIN_SOLIDITY) return null;

  // Paper reflects every channel well, whatever the light; a coloured garment
  // is dark in at least one of them next to the brightest things in the photo.
  const paperness = Math.min(1, ...light.map((sum, channel) => (sum / area) / brightestChannels[channel]));
  if (paperness < MIN_PAPERNESS) return null;
  const score = rectFit
    * Math.sqrt(solidity)
    * (1 - (CHROMA_SPREAD_WEIGHT * chromaSpread / MAX_CHROMA_SPREAD))
    * Math.sqrt(paperness)
    * (touched.size ? CUT_BY_FRAME_WEIGHT : 1);
  return { score, area, rect, rectFit, solidity, pixels: Int32Array.from(pixels) };
}

function measureReference({ component, data, channels, width, height }) {
  const member = new Uint8Array(width * height);
  for (const index of component.pixels) member[index] = 1;
  let current = Array.from(component.pixels);
  // Stay clear of the rim, where the sheet blends with the hand and the background.
  const rounds = Math.max(1, Math.round(component.rect.short * 0.06));
  for (let round = 0; round < rounds; round += 1) {
    const kept = current.filter((index) => {
      const x = index % width;
      const y = (index - x) / width;
      return x > 0 && x < width - 1 && y > 0 && y < height - 1 && member[index - 1] && member[index + 1] && member[index - width] && member[index + width];
    });
    if (kept.length < 24) break;
    const keptSet = new Set(kept);
    for (const index of current) if (!keptSet.has(index)) member[index] = 0;
    current = kept;
  }
  const usable = current.filter((index) => {
    const offset = index * channels;
    return data[offset] < CLIPPED_LEVEL && data[offset + 1] < CLIPPED_LEVEL && data[offset + 2] < CLIPPED_LEVEL;
  });
  const clippedShare = 1 - (usable.length / current.length);
  if (clippedShare > MAX_CLIPPED_SHARE) return { clippedShare, srgb: null };
  return { clippedShare, srgb: [0, 1, 2].map((channel) => median(usable.map((index) => data[(index * channels) + channel]))) };
}

/**
 * Locates the sheet. `side` is the half of the *image* it is expected in
 * ("left", "right", or "any" by default: which half the hand ends up in depends
 * on who holds the camera and on mirroring). The bytes are read as stored, so
 * apply the EXIF rotation first or left and right will not mean what they say.
 *
 * Returns `{ found: false, reason: "not_found" }`, or the sheet with its colour.
 * A sheet that is found but cannot be trusted as a reference keeps `found: true`
 * and says why in `reason` ("overexposed", "too_dark").
 */
export async function detectWhiteReference(bytes, options = {}) {
  const side = options.side ?? "any";
  if (!SIDES.has(side)) throw new RangeError(`Unknown side: ${side}`);
  const { data, width, height, channels } = await analysisPixels(bytes);
  const total = width * height;
  if (channels < 3 || total < 64) return { found: false, reason: "not_found" };

  const luma = new Float32Array(total);
  const linear = [new Float32Array(total), new Float32Array(total), new Float32Array(total)];
  const chromaR = new Float32Array(total);
  const chromaB = new Float32Array(total);
  for (let index = 0; index < total; index += 1) {
    const offset = index * channels;
    const r = SRGB_TO_LINEAR[data[offset]];
    const g = SRGB_TO_LINEAR[data[offset + 1]];
    const b = SRGB_TO_LINEAR[data[offset + 2]];
    linear[0][index] = r; linear[1][index] = g; linear[2][index] = b;
    const sum = r + g + b + 1e-4;
    luma[index] = (LUMA[0] * r) + (LUMA[1] * g) + (LUMA[2] * b);
    chromaR[index] = r / sum;
    chromaB[index] = b / sum;
  }
  const brightest = Math.max(percentile(luma, 0.995), 0.02);
  const brightestChannels = linear.map((values) => Math.max(percentile(values, 0.995), 0.01));

  // Paper is flat: a step in brightness or in tint is where it ends, even when
  // what lies behind it is just as bright.
  const edge = new Uint8Array(total);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width) + x;
      const left = x > 0 ? index - 1 : index;
      const right = x < width - 1 ? index + 1 : index;
      const up = y > 0 ? index - width : index;
      const down = y < height - 1 ? index + width : index;
      const lumaStep = Math.max(Math.abs(luma[right] - luma[left]), Math.abs(luma[down] - luma[up])) / (luma[index] + 0.02);
      const chromaStep = Math.max(
        Math.abs(chromaR[right] - chromaR[left]) + Math.abs(chromaB[right] - chromaB[left]),
        Math.abs(chromaR[down] - chromaR[up]) + Math.abs(chromaB[down] - chromaB[up]),
      );
      if (lumaStep > EDGE_LUMA_STEP || chromaStep > EDGE_CHROMA_STEP) edge[index] = 1;
    }
  }

  // No single brightness cut suits every photo: too low and the sheet merges
  // with the hand, too high and a shaded sheet is lost. Each level is tried and
  // the most sheet-like region wins.
  const candidates = [];
  const labels = new Int32Array(total);
  const queue = new Int32Array(total);
  for (const level of BRIGHTNESS_LEVELS) {
    const floor = level * brightest;
    labels.fill(0);
    let id = 0;
    for (let seed = 0; seed < total; seed += 1) {
      if (labels[seed] || edge[seed] || luma[seed] < floor) continue;
      id += 1;
      let head = 0; let tail = 0;
      queue[tail] = seed; tail += 1; labels[seed] = id;
      while (head < tail) {
        const index = queue[head]; head += 1;
        const x = index % width;
        const visit = (next) => {
          if (labels[next] || edge[next] || luma[next] < floor) return;
          labels[next] = id; queue[tail] = next; tail += 1;
        };
        if (x > 0) visit(index - 1);
        if (x < width - 1) visit(index + 1);
        if (index >= width) visit(index - width);
        if (index < total - width) visit(index + width);
      }
      const component = describeComponent({ pixels: queue.subarray(0, tail), labels, id, width, height, linear, chromaR, chromaB, brightestChannels, side });
      if (component && component.score >= MIN_SCORE) candidates.push(component);
    }
  }
  if (!candidates.length) return { found: false, reason: "not_found" };
  let best = candidates.reduce((top, candidate) => (candidate.score > top.score ? candidate : top));
  // A high cut keeps only the brighter end of an unevenly lit sheet, and that
  // piece is a rectangle too. The whole sheet, seen at a lower cut, wins over it.
  const anchor = best.pixels[0];
  for (const candidate of candidates) {
    if (candidate.area > best.area && candidate.score >= best.score * WHOLE_SHEET_SCORE && candidate.pixels.includes(anchor)) best = candidate;
  }

  const quad = best.rect.corners.map(([x, y]) => [(x + 0.5) / width, (y + 0.5) / height]);
  const sheet = {
    found: true,
    reason: null,
    confidence: Number(best.score.toFixed(3)),
    quad,
    areaShare: Number((best.area / total).toFixed(4)),
    shape: { rectFit: Number(best.rectFit.toFixed(3)), solidity: Number(best.solidity.toFixed(3)) },
  };
  const measured = measureReference({ component: best, data, channels, width, height });
  sheet.clippedShare = Number(measured.clippedShare.toFixed(3));
  if (!measured.srgb) return { ...sheet, reason: "overexposed" };
  const reference = measured.srgb.map((value) => SRGB_TO_LINEAR[value]);
  sheet.reference = { srgb: measured.srgb, linear: reference };
  if (luminance(reference) < MIN_REFERENCE_LUMA || Math.min(...reference) <= 0) return { ...sheet, reason: "too_dark" };
  return sheet;
}

/**
 * Per-channel gains, in linear light, that make the reference neutral without
 * changing its luminance. With `exposure`, the sheet is also brought to the
 * brightness white paper should have, within `maxExposureGain` either way.
 * Returns null when the cast is too strong to be a sheet of white paper.
 */
export function computeWhiteBalanceGains(reference, options = {}) {
  const y = luminance(reference);
  const gains = reference.map((channel) => y / channel);
  if (!gains.every(Number.isFinite) || Math.max(...gains) / Math.min(...gains) > MAX_GAIN_RATIO) return null;
  if (!options.exposure) return gains;
  const target = options.targetLuminance ?? 0.8;
  const limit = options.maxExposureGain ?? 2;
  const lift = Math.min(limit, Math.max(1 / limit, target / y));
  return gains.map((gain) => gain * lift);
}

/**
 * Applies linear-light channel gains to a whole image and returns a PNG.
 * Burnt-out areas carry no colour to correct: scaling them would tint a blown
 * window or a reflection, so the correction fades out as a pixel nears white.
 */
export async function applyChannelGains(bytes, gains) {
  const { data, info } = await sharp(bytes).toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const tables = gains.map((gain) => Uint8Array.from({ length: 256 }, (_, value) => linearToSrgb8(SRGB_TO_LINEAR[value] * gain)));
  for (let offset = 0; offset < data.length; offset += info.channels) {
    const darkest = Math.min(data[offset], data[offset + 1], data[offset + 2]);
    const keep = darkest > HIGHLIGHT_START ? (darkest - HIGHLIGHT_START) / (255 - HIGHLIGHT_START) : 0;
    for (let channel = 0; channel < 3; channel += 1) {
      const value = data[offset + channel];
      const corrected = tables[channel][value];
      data[offset + channel] = keep ? Math.round(corrected + ((value - corrected) * keep)) : corrected;
    }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).png().toBuffer();
}

/**
 * Finds the sheet and corrects the image against it. When nothing can be
 * corrected the input bytes come back untouched, with the reason.
 */
export async function balanceWithWhiteReference(bytes, options = {}) {
  const detection = await detectWhiteReference(bytes, options);
  if (!detection.found || detection.reason) return { image: bytes, applied: false, reason: detection.reason || "not_found", detection };
  const gains = computeWhiteBalanceGains(detection.reference.linear, options);
  if (!gains) return { image: bytes, applied: false, reason: "cast_too_strong", detection };
  return { image: await applyChannelGains(bytes, gains), applied: true, reason: null, gains: gains.map((gain) => Number(gain.toFixed(4))), detection };
}

/**
 * The import's use of the above: correction is a courtesy, so nothing that goes
 * wrong in it may cost the user the photo. `outcome` is what the import job
 * keeps and the UI shows; `sheet` is the outline found, as fractions of the frame.
 */
export async function balanceImportPhoto(bytes) {
  try {
    const { image, applied, reason, gains = null, detection } = await balanceWithWhiteReference(bytes);
    const sheet = detection.quad?.map((corner) => corner.map((value) => Number(value.toFixed(4)))) ?? null;
    return { image, outcome: { applied, reason, gains, sheet } };
  } catch (error) {
    console.warn(`[import] White balance skipped: ${error.message}`);
    return { image: bytes, outcome: { applied: false, reason: "failed", gains: null, sheet: null } };
  }
}
