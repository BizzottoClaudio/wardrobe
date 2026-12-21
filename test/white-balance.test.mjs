import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { applyChannelGains, balanceWithWhiteReference, computeWhiteBalanceGains, detectWhiteReference } from "../scripts/white-balance.mjs";

const WIDTH = 800;
const HEIGHT = 600;
const WARM = [1, 0.8, 0.52];
const GREY = [0.3, 0.3, 0.3];
const SKIN = [0.55, 0.36, 0.26];

const encode = (value) => {
  const channel = Math.min(1, Math.max(0, value));
  return Math.round(255 * (channel <= 0.0031308 ? channel * 12.92 : (1.055 * (channel ** (1 / 2.4))) - 0.055));
};

const box = (left, top, width, height) => (x, y) => x >= left && x < left + width && y >= top && y < top + height;
const tilted = (cx, cy, width, height, degrees) => {
  const angle = (degrees * Math.PI) / 180;
  return (x, y) => {
    const u = ((x - cx) * Math.cos(angle)) + ((y - cy) * Math.sin(angle));
    const v = ((y - cy) * Math.cos(angle)) - ((x - cx) * Math.sin(angle));
    return Math.abs(u) <= width / 2 && Math.abs(v) <= height / 2;
  };
};
const disc = (cx, cy, radius) => (x, y) => ((x - cx) ** 2) + ((y - cy) ** 2) <= radius ** 2;

// Shapes are painted in order over a neutral grey room; `cast` is the light.
async function scene(shapes, cast = WARM) {
  const data = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      let colour = GREY;
      for (const shape of shapes) if (shape.contains(x, y)) colour = typeof shape.colour === "function" ? shape.colour(x, y) : shape.colour;
      const offset = ((y * WIDTH) + x) * 3;
      for (let channel = 0; channel < 3; channel += 1) data[offset + channel] = encode(colour[channel] * cast[channel]);
    }
  }
  return sharp(data, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } }).png().toBuffer();
}

async function pixelAt(bytes, x, y) {
  const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = ((y * info.width) + x) * info.channels;
  return [data[offset], data[offset + 1], data[offset + 2]];
}

const spread = (pixel) => Math.max(...pixel) - Math.min(...pixel);
const garment = { contains: box(250, 150, 200, 320), colour: [0.08, 0.16, 0.42] };
const paper = (contains, level = 0.85) => ({ contains, colour: [level, level, level] });
const thumb = { contains: box(555, 345, 34, 50), colour: SKIN };

test("a handheld sheet in the right half neutralises a warm cast", async () => {
  const image = await scene([garment, paper(box(560, 200, 130, 180)), thumb]);
  assert.ok(spread(await pixelAt(image, 100, 100)) > 30, "the scene starts with a visible cast");

  const result = await balanceWithWhiteReference(image);
  assert.equal(result.applied, true);
  assert.equal(result.reason, null);
  const xs = result.detection.quad.map(([x]) => x * WIDTH);
  const ys = result.detection.quad.map(([, y]) => y * HEIGHT);
  assert.ok(Math.abs(Math.min(...xs) - 560) < 8 && Math.abs(Math.max(...xs) - 690) < 8, `sheet outline x ${xs}`);
  assert.ok(Math.abs(Math.min(...ys) - 200) < 8 && Math.abs(Math.max(...ys) - 380) < 8, `sheet outline y ${ys}`);

  assert.ok(spread(await pixelAt(result.image, 100, 100)) <= 3, "the grey room is neutral again");
  assert.ok(spread(await pixelAt(result.image, 625, 260)) <= 3, "the sheet is neutral");
  const [r, , b] = await pixelAt(result.image, 350, 300);
  assert.ok(b > r + 60, "the garment keeps its own colour");
});

test("a tilted, unevenly lit sheet is still found", async () => {
  const shaded = { contains: tilted(620, 300, 120, 170, 14), colour: (x) => { const level = 0.7 + (0.2 * ((x - 540) / 160)); return [level, level, level]; } };
  const result = await balanceWithWhiteReference(await scene([garment, shaded]));
  assert.equal(result.applied, true);
  assert.ok(spread(await pixelAt(result.image, 100, 100)) <= 4);
  // The whole sheet, not just its brighter end: 120 x 170 of 800 x 600.
  assert.ok(result.detection.areaShare > 0.036, `sheet covers ${result.detection.areaShare} of the frame`);
});

test("the sheet is only looked for in the expected half", async () => {
  const image = await scene([garment, paper(box(60, 200, 130, 180))]);
  assert.equal((await detectWhiteReference(image)).found, true, "either half by default");
  assert.deepEqual(await detectWhiteReference(image, { side: "right" }), { found: false, reason: "not_found" });
  await assert.rejects(detectWhiteReference(image, { side: "destra" }), RangeError);
  assert.equal((await detectWhiteReference(image, { side: "left" })).found, true);
  assert.equal((await detectWhiteReference(image, { side: "any" })).found, true);
});

// Window light from one side: the tint drifts across the sheet, as in real photos.
const unevenTint = {
  contains: tilted(200, 330, 170, 240, 18),
  colour: (x) => { const drift = 0.16 * ((x - 200) / 120); return [0.62 * (1 - drift), 0.66, 0.8 * (1 + drift)]; },
};

test("a sheet whose tint drifts from one side to the other is still found", async () => {
  const result = await balanceWithWhiteReference(await scene([garment, unevenTint], [1, 1, 1]));
  assert.equal(result.applied, true);
  assert.ok(result.detection.areaShare > 0.07, `sheet covers ${result.detection.areaShare} of the frame`);
  assert.ok(result.detection.confidence > 0.6, `confidence ${result.detection.confidence}`);
});

test("sensor noise does not hide the sheet", async () => {
  const { data, info } = await sharp(await scene([garment, paper(box(560, 200, 130, 180)), thumb])).raw().toBuffer({ resolveWithObject: true });
  let seed = 7;
  const random = () => { seed = ((seed * 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let index = 0; index < data.length; index += 1) data[index] = Math.min(255, Math.max(0, Math.round(data[index] + ((random() + random() + random() - 1.5) * 24))));
  const result = await balanceWithWhiteReference(await sharp(data, { raw: info }).png().toBuffer());
  assert.equal(result.applied, true);
  assert.ok(Math.abs(result.detection.areaShare - ((130 * 180) / (WIDTH * HEIGHT))) < 0.01, `sheet covers ${result.detection.areaShare} of the frame`);
});

test("a sheet cut by one side of the frame is still found", async () => {
  const result = await balanceWithWhiteReference(await scene([garment, paper(box(690, 200, 110, 180))]));
  assert.equal(result.applied, true);
  assert.ok(spread(await pixelAt(result.image, 100, 100)) <= 3);
});

test("a photo without a sheet comes back untouched", async () => {
  const image = await scene([garment]);
  const result = await balanceWithWhiteReference(image);
  assert.equal(result.applied, false);
  assert.equal(result.reason, "not_found");
  assert.equal(result.image, image);
});

test("a coloured garment is not taken for the sheet, under any light", async () => {
  for (const [name, colour] of Object.entries({ blue: [0.08, 0.16, 0.42], red: [0.5, 0.05, 0.05], green: [0.1, 0.3, 0.12] })) {
    for (const cast of [[1, 1, 1], WARM, [0.7, 0.85, 1]]) {
      const result = await balanceWithWhiteReference(await scene([{ contains: box(250, 150, 200, 320), colour }], cast));
      assert.equal(result.reason, "not_found", `${name} under ${cast}`);
    }
  }
});

test("a bright shape that is not a rectangle is not taken for the sheet", async () => {
  const result = await balanceWithWhiteReference(await scene([garment, paper(disc(620, 300, 80))]));
  assert.equal(result.reason, "not_found");
});

test("a bright surface running off several sides of the frame is not the sheet", async () => {
  const result = await balanceWithWhiteReference(await scene([garment, paper(box(600, 0, 200, 600))]));
  assert.equal(result.reason, "not_found");
});

test("a burnt-out sheet is found but refused as a reference", async () => {
  const image = await scene([garment, paper(box(560, 200, 130, 180), 1.6)], [1, 1, 1]);
  const result = await balanceWithWhiteReference(image);
  assert.equal(result.detection.found, true);
  assert.equal(result.applied, false);
  assert.equal(result.reason, "overexposed");
  assert.equal(result.image, image);
});

test("exposure correction lifts a dim sheet, within its cap", async () => {
  const image = await scene([garment, paper(box(560, 200, 130, 180), 0.5)], [0.7, 0.6, 0.45]);
  const colourOnly = await balanceWithWhiteReference(image);
  const lifted = await balanceWithWhiteReference(image, { exposure: true });
  const before = (await pixelAt(colourOnly.image, 625, 260))[1];
  const after = (await pixelAt(lifted.image, 625, 260))[1];
  assert.ok(after > before + 30, `sheet goes from ${before} to ${after}`);
  assert.ok(spread(await pixelAt(lifted.image, 625, 260)) <= 3);
  assert.ok(Math.max(...lifted.gains) / Math.max(...colourOnly.gains) <= 2.001);
});

test("gains keep the reference luminance and refuse an implausible cast", () => {
  const gains = computeWhiteBalanceGains([0.8, 0.6, 0.4]);
  const corrected = [0.8 * gains[0], 0.6 * gains[1], 0.4 * gains[2]];
  assert.ok(Math.abs(corrected[0] - corrected[1]) < 1e-9 && Math.abs(corrected[1] - corrected[2]) < 1e-9);
  assert.ok(Math.abs(corrected[0] - ((0.2126 * 0.8) + (0.7152 * 0.6) + (0.0722 * 0.4))) < 1e-9);
  assert.equal(computeWhiteBalanceGains([0.9, 0.5, 0.1]), null);
});

test("burnt-out areas stay white instead of taking the opposite tint", async () => {
  const swatch = async (value) => pixelAt(await applyChannelGains(await sharp({ create: { width: 2, height: 2, channels: 3, background: { r: value, g: value, b: value } } }).png().toBuffer(), [1.1, 1, 0.75]), 0, 0);
  assert.deepEqual(await swatch(255), [255, 255, 255]);
  assert.ok(spread(await swatch(240)) > 20, "below the highlights the correction is complete");
});

test("gains leave transparency alone", async () => {
  const input = await sharp({ create: { width: 4, height: 4, channels: 4, background: { r: 200, g: 160, b: 120, alpha: 0.5 } } }).png().toBuffer();
  const output = await applyChannelGains(input, [1, 1.2, 1.5]);
  const { data, info } = await sharp(output).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4);
  assert.equal(data[3], 128);
  assert.ok(data[2] > 120);
});
