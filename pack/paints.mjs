// The game tells its materials apart by exact paint colours and by a finish
// code. The browser version looks them up once, here, and draws by number.
export const M = {
  plain: 0, turf: 1, road: 2, lot: 3, yard: 4, setts: 5, settLine: 6, flags: 7, blocks: 8, kerb: 9,
  kerbCap: 10, kerbFace: 11, bitumen: 12, gravel: 13, stripe: 14, bayLine: 15, wornLine: 16, channel: 17,
  clay: 18, slate: 19, laidSlate: 20, bark: 21, cutGrass: 22, soil: 23, field: 24, thatch: 25, metalRoof: 26,
  pane: 27, chrome: 28, oldBrick: 29, houseBrick: 30, render: 31, stone: 32, weathered: 33, timber: 34, hedge: 35, sign: 36,
  carPaint: 40, carGlass: 41, carAlloy: 42, carTrim: 43, carPlate: 44, carTyre: 45, carWheel: 46, carMirror: 47, carLamp: 48,
};
const byPaint = new Map();
const put = (m, ...list) => list.forEach(([r, g, b]) => byPaint.set(r << 16 | g << 8 | b, m));
put(M.turf, [137, 147, 90]);
put(M.road, [80, 80, 84]);
put(M.lot, [103, 105, 106]);
put(M.yard, [116, 118, 118]);
put(M.setts, [130, 125, 119]);
put(M.settLine, [219, 192, 109]);
put(M.flags, [171, 161, 142]);
put(M.blocks, [152, 103, 90]);
put(M.kerb, [178, 171, 160], [151, 142, 126], [156, 148, 134], [140, 134, 123], [148, 142, 132], [163, 155, 141]);
put(M.bitumen, [172, 163, 145], [155, 149, 137], [136, 132, 126], [121, 121, 119]);
put(M.gravel, [211, 194, 163]);
put(M.stripe, [236, 231, 215], [225, 223, 211], [222, 197, 117]);
put(M.bayLine, [221, 216, 201], [228, 221, 202]);
put(M.wornLine, [205, 180, 105]);
put(M.channel, [62, 59, 57], [39, 40, 41]);
put(M.clay, [133, 77, 61], [119, 71, 54], [112, 71, 57], [89, 58, 48]);
put(M.slate, [170, 167, 154], [73, 55, 51], [78, 80, 86], [81, 79, 87], [69, 68, 81], [85, 72, 71], [73, 72, 80], [73, 75, 81]);
put(M.bark, [82, 70, 56]);
put(M.cutGrass, [99, 132, 69], [104, 137, 72], [137, 148, 83], [183, 166, 111], [68, 133, 104], [218, 215, 190]);
put(M.soil, [100, 77, 64], [81, 59, 48]);
put(M.field, [146, 124, 72]);
put(M.thatch, [103, 80, 57]);
put(M.metalRoof, [184, 189, 190], [184, 190, 190], [183, 189, 190], [156, 166, 168]);
put(M.chrome, [169, 175, 182]);

/// Material for a paint (0xRRGGBB) and a finish code (0 when there is none, 62 for lettering).
export function material(paint, finish) {
  if (finish === 62) return M.sign;
  if (finish > 10) return M.timber;
  if (finish === 6) return M.laidSlate;
  if (finish === 5) return M.weathered;
  if (finish > 0) return [0, M.oldBrick, M.houseBrick, M.render, M.stone][finish] ?? M.render;
  const r = paint >> 16, g = paint >> 8 & 255, b = paint & 255;
  if (r === 178 && g === 172) return M.kerbCap;
  if (r === 116 && g === 111) return M.kerbFace;
  const known = byPaint.get(paint);
  if (known !== undefined) return known;
  if ((r === 52 && Math.abs(b - 81) < 8) || (r === 67 && b === 97) || (r === 70 && b === 101)) return M.pane;
  if (g > r + 11 && g > b + 24 && g < 140) return M.hedge;
  return M.plain;
}

/// Cars use their own finish codes.
export const carMaterial = finish => [M.carTrim, M.carPaint, M.carGlass, M.carAlloy, M.carLamp, M.carPlate, M.carTyre, M.carWheel, M.carMirror][finish] ?? M.carTrim;
