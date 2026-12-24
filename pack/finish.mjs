// Writes the packed tiles, pictures and maps to the output folder.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { MeshoptEncoder } from 'meshoptimizer';
import { M, material, carMaterial } from './paints.mjs';

const pressed = b => zlib.deflateRawSync(b, { level: 9 });
/// One packed file: header length, header, then the parts it lists.
function bundle(header, blobs) {
  const text = Buffer.from(JSON.stringify(header)), size = Buffer.alloc(4);
  size.writeUInt32LE(text.length);
  return pressed(Buffer.concat([size, text, ...blobs]));
}
class Parts {
  constructor() { this.at = 0; this.blobs = []; }
  add(b) { const at = this.at; this.blobs.push(Buffer.from(b.buffer, b.byteOffset, b.length)); this.at += b.length; return [at, b.length]; }
  part(p) { return p.ib ? { v: p.v, i: p.i, vb: this.add(p.vb), ib: this.add(p.ib) } : { n: p.n, vb: this.add(p.vb) }; }
}
const raw = (folder, name) => {
  const d = fs.readFileSync(path.join(folder, name)), n = d.indexOf(10), [w, h, c] = d.subarray(0, n).toString().split(' ').map(Number);
  return sharp(d.subarray(n + 1), { raw: { width: w, height: h, channels: c }, limitInputPixels: false });
};

export async function finish({ from, to, resources, source, palette, tiles, say, TILE, UNIT, GROUP, Soup, encode, octahedral, clamp16, byte }) {
  await MeshoptEncoder.ready;
  const { scene } = source, write = (name, data) => { fs.mkdirSync(path.dirname(path.join(to, name)), { recursive: true }); fs.writeFileSync(path.join(to, name), data); };

  // Close range files hold four tiles each. Outlying farmland joins bigger groups.
  const near = new Map(), index = [], far = [new Parts(), new Parts(), new Parts(), new Parts()], farTiles = [[], [], [], []];
  tiles.sort((a, b) => a.i - b.i || a.j - b.j);
  const group = t => {
    const a = Math.floor(t.i / GROUP), b = Math.floor(t.j / GROUP);
    return a + '_' + b;
  };
  const weight = new Map();
  for (const t of tiles) { let n = 0; for (const k in t.parts) if (t.parts[k] && k !== 'far' && k !== 'crowns') n += t.parts[k].vb.length; weight.set(group(t), (weight.get(group(t)) ?? 0) + n); }
  const file = t => weight.get(group(t)) > 60000 ? 'n' + group(t) : 'w' + Math.floor(t.i / GROUP / 4) + '_' + Math.floor(t.j / GROUP / 4);
  for (const t of tiles) {
    const name = file(t); let f = near.get(name); if (!f) near.set(name, f = { parts: new Parts(), tiles: [] });
    const e = { i: t.i, j: t.j };
    for (const k of ['solid', 'near', 'stock', 'leaves', 'under', 'windows']) if (t.parts[k]) e[k] = f.parts.part(t.parts[k]);
    f.tiles.push(e); index.push([t.i, t.j, name]);
    const q = (t.i < 0 ? 0 : 1) + (t.j < 0 ? 0 : 2), d = { i: t.i, j: t.j };
    if (t.parts.far) d.far = far[q].part(t.parts.far);
    if (t.parts.crowns) d.crowns = far[q].part(t.parts.crowns);
    if (d.far || d.crowns) farTiles[q].push(d);
  }
  let bytes = 0;
  for (const [name, f] of near) { const b = bundle({ tiles: f.tiles }, f.parts.blobs); bytes += b.length; write(`town/${name}.bin`, b); }
  say(`${near.size} close range files, ${(bytes / 1e6).toFixed(1)} MB`);
  bytes = 0;
  far.forEach((p, q) => { const b = bundle({ tiles: farTiles[q] }, p.blobs); bytes += b.length; write(`town/far${q}.bin`, b); });
  say(`4 distant files, ${(bytes / 1e6).toFixed(1)} MB`);

  // Colour table: paint, then material number. The top bit marks ground that uses the light map.
  const rows = palette.map(k => { const f = k % 64, p = Math.floor(k / 64); return [p >> 16, p >> 8 & 255, p & 255, f === 63 ? material(p, 0) | 128 : material(p, f)]; });
  const carRow = new Map(), extra = new Parts(), header = { bodies: [], glass: null, water: [], pictures: [], lamps: [] };
  const body = id => {
    const { v, n } = source.mesh(id), soup = new Soup();
    for (const i of n) {
      const j = i * 11, u = v[j + 9], f = Math.round(-u) - 1, paint = byte(v[j + 6]) << 16 | byte(v[j + 7]) << 8 | byte(v[j + 8]);
      const key = paint * 16 + f; let r = carRow.get(key);
      if (r === undefined) { carRow.set(key, r = rows.length); rows.push([paint >> 16, paint >> 8 & 255, paint & 255, paint === 0x010203 ? M.carPaint : carMaterial(f)]); }
      const local = [u + f + 1, v[j + 10] - Math.round(v[j + 10])], o = octahedral(v[j + 3], v[j + 4], v[j + 5]);
      soup.corner(clamp16(v[j] * UNIT) & 65535 | clamp16(v[j + 1] * UNIT) << 16, clamp16(v[j + 2] * UNIT) & 65535 | r << 16,
        clamp16(local[0] * UNIT) & 65535 | clamp16(local[1] * UNIT) << 16, o[0] & 255 | (o[1] & 255) << 8);
    }
    const w = soup.weld(); return extra.part(encode(w.vertices, w.index));
  };
  const farBodies = scene.bodies.slice(0, 3).map(b => body(b.far));
  header.bodies = scene.bodies.map((b, i) => ({ near: body(b.near), far: farBodies[i % 3] }));
  header.cars = scene.motors.map(m => [m.x, m.y, m.z, m.ux, m.uy, m.gx, m.gy, m.id, m.paint].map(x => +x.toFixed(4)));

  // Water, shop glass, lamps and painted boards are few. Keep them as floats.
  const floats = (id, m, cols) => {
    const { v, n } = source.mesh(id), out = new Float32Array(v.length / 11 * cols.length);
    for (let j = 0, k = 0; j < v.length; j += 11) {
      const p = [v[j], v[j + 1], v[j + 2]], q = [...v.subarray(j, j + 11)];
      for (let a = 0; a < 3; a++) { q[a] = m[a] * p[0] + m[4 + a] * p[1] + m[8 + a] * p[2] + m[12 + a]; q[3 + a] = m[a] * v[j + 3] + m[4 + a] * v[j + 4] + m[8 + a] * v[j + 5]; }
      for (const c of cols) out[k++] = q[c];
    }
    return { v: extra.add(new Uint8Array(out.buffer)), i: extra.add(new Uint8Array(n.buffer.slice(n.byteOffset, n.byteOffset + n.byteLength))), w: cols.length };
  };
  const pictures = new Set();
  for (const it of scene.items) {
    const l = scene.looks[it.look];
    if (l.kind === 'water') header.water.push(floats(it.mesh, it.matrix, [0, 1, 2, 9, 10]));
    if (l.kind === 'shopglass') header.glass = floats(it.mesh, it.matrix, [0, 1, 2, 3, 4, 5, 9, 10]);
    if (l.kind === 'picture') { header.pictures.push({ ...floats(it.mesh, it.matrix, [0, 1, 2, 3, 4, 5, 9, 10]), name: l.picture }); pictures.add(l.picture); }
    if (l.kind === 'plain' && it.name) header.lamps.push({ ...floats(it.mesh, it.matrix, [0, 1, 2]), name: it.name, colour: l.colour });
  }
  // Four-byte alignment lets the page read the float parts in place.
  write('extra.bin', bundle(header, extra.blobs));
  write('palette.bin', pressed(Buffer.from(rows.flat())));

  // Heights as differences between neighbours, and one bit per 40 cm for where a bike can go.
  const h = new Int16Array(new Uint8Array(fs.readFileSync(path.join(from, 'heights.bin'))).buffer), d = new Int16Array(h.length), w = scene.heights.width;
  for (let i = 0; i < h.length; i++) d[i] = i % w ? h[i] - h[i - 1] : i ? h[i] - h[i - w] : h[i];
  write('heights.bin', pressed(Buffer.from(d.buffer)));
  const walk = fs.readFileSync(path.join(from, 'Walk.lzfse')), bits = Buffer.alloc(walk.length / 8);
  for (let i = 0; i < walk.length; i++) if (walk[i]) bits[i >> 3] |= 1 << (i & 7);
  write('walk.bin', pressed(bits));

  const flat = l => l.flatMap(p => [Math.round((p.x ?? p[0]) * 10), Math.round((p.y ?? p[1]) * 10)]);
  write('map.json', JSON.stringify({
    tile: TILE, unit: UNIT, tiles: index, heights: scene.heights, walk: { x: -1600, y: -1140, step: 0.4, width: 8000, height: 5800 },
    bridges: scene.bridges, stops: scene.stops, boundary: flat(scene.boundary), greens: scene.greens.map(flat), streams: scene.streams.map(flat), buildings: scene.buildings.map(flat),
    roads: scene.roads.map(r => ({ n: r.name, w: r.width, p: flat(r.points) })), rows: rows.length,
  }));

  // Pictures. The scans are half size, and only the two used channels of the relief matter.
  const scans = ['asphalt_02', 'asphalt_04', 'grass_ground', 'leafy_grass', 'red_bricks_04', 'brick_wall_09', 'white_stucco', 'stone_wall_02', 'red_slate_roof_tiles_01', 'roof_slates_03', 'bark_willow_02', 'rough_wood'];
  const have = fs.readdirSync(resources);
  const jobs = scans.flatMap((s, i) => {
    const colour = have.find(f => f.startsWith(s) && f.includes('diff')), relief = have.find(f => f.startsWith(s) && f.includes('nor'));
    if (!colour) throw Error('No scan called ' + s);
    const out = [sharp(path.join(resources, colour)).resize(1024, 1024).jpeg({ quality: 80, mozjpeg: true }).toBuffer().then(b => write(`scans/c${i}.jpg`, b))];
    if (relief) out.push(sharp(path.join(resources, relief)).resize(512, 512).jpeg({ quality: 84, chromaSubsampling: '4:4:4' }).toBuffer().then(b => write(`scans/r${i}.jpg`, b)));
    return out;
  });
  jobs.push(raw(from, 'spray.raw').webp({ quality: 86, alphaQuality: 100 }).toFile(path.join(to, 'spray.webp')));
  jobs.push(raw(from, 'light-centre.raw').webp({ quality: 88 }).toFile(path.join(to, 'light-centre.webp')));
  jobs.push(raw(from, 'light-town.raw').resize(3200, 2304).webp({ quality: 86 }).toFile(path.join(to, 'light-town.webp')));
  jobs.push(raw(from, 'turf.raw').resize(3100, 2240).webp({ quality: 80 }).toFile(path.join(to, 'turf.webp')));
  jobs.push(raw(from, 'plates.raw').resize(2048).webp({ quality: 80 }).toFile(path.join(to, 'plates.webp')));
  jobs.push(sharp(path.join(resources, 'Afternoon.jpg')).toFile(path.join(to, 'sky.jpg')));
  for (const p of pictures) jobs.push(raw(from, p + '.raw').resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(to, p + '.webp')));
  await Promise.all(jobs);
  const list = fs.readdirSync(to, { recursive: true }).filter(f => fs.statSync(path.join(to, f)).isFile());
  say(`${list.length} files, ${(list.reduce((t, f) => t + fs.statSync(path.join(to, f)).size, 0) / 1e6).toFixed(1)} MB in all`);
}
