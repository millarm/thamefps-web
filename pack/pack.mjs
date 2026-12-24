// Turns the exported town into files that a browser can stream.
//     node pack/pack.mjs <export folder> <output folder> <game resources>
// The town is cut into 80 m tiles. Each tile has a full mesh, a layer of small
// parts for close range, a simplified mesh for the distance, and its foliage.
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { ShapeUtils, Vector2 } from 'three';

const TILE = 80, UNIT = 512, GROUP = 2;      // metres, steps per metre, tiles per side of a file
const SMALL = 0.85;                          // parts under this size are close range only
const STRIDE = 16, THREADS = 4;

/* Tables that every thread must agree on are built first, in the main thread. */
class Source {
  constructor(folder) {
    this.scene = JSON.parse(fs.readFileSync(path.join(folder, 'scene.json')));
    this.file = fs.openSync(path.join(folder, 'meshes.bin'));
  }
  mesh(i) {
    const m = this.scene.meshes[i], v = Buffer.alloc(m.vertices * 44), n = Buffer.alloc(m.indices * 4);
    fs.readSync(this.file, v, 0, v.length, m.vertexAt);
    fs.readSync(this.file, n, 0, n.length, m.indexAt);
    return { v: new Float32Array(v.buffer, v.byteOffset, v.length / 4), n: new Uint32Array(n.buffer, n.byteOffset, n.length / 4) };
  }
}
/// Shop signs arrive as letter outlines. Holes are the loops inside other loops.
const SIGN = 62;
const signKey = l => l.colour.reduce((t, x) => t * 256 + Math.round(x * 255), 0) * 64 + SIGN;
function lettering(label) {
  const loops = label.loops.filter(l => l.length > 2).map(l => l.map(q => new Vector2(q[0], q[1])));
  const area = loops.map(l => Math.abs(ShapeUtils.area(l)));
  const inside = (q, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i].y > q.y !== l[j].y > q.y && q.x < (l[j].x - l[i].x) * (q.y - l[i].y) / (l[j].y - l[i].y) + l[i].x) c = !c; return c; };
  const around = loops.map((l, i) => loops.map((_, j) => j).filter(j => j !== i && area[j] > area[i] && inside(l[0], loops[j])));
  const out = [], m = label.matrix;
  loops.forEach((l, i) => {
    if (around[i].length % 2) return;
    const holes = loops.filter((_, j) => around[j].length === around[i].length + 1 && around[j].includes(i));
    if (ShapeUtils.isClockWise(l)) l.reverse();
    holes.forEach(h => ShapeUtils.isClockWise(h) || h.reverse());
    const all = [l, ...holes].flat();
    for (const t of ShapeUtils.triangulateShape(l, holes)) {
      out.push(t.map(k => {
        const { x, y } = all[k], lift = 0.004 / Math.hypot(m[8], m[9], m[10]);
        return [0, 1, 2].map(a => m[a] * x + m[4 + a] * y + m[8 + a] * lift + m[12 + a]);
      }));
    }
  });
  const n = Math.hypot(m[8], m[9], m[10]);
  return { triangles: out, normal: [m[8] / n, m[9] / n, m[10] / n] };
}
const byte = x => Math.round(Math.sqrt(Math.max(0, x)) * 255);
const finishOf = (u, v) => u < -10 ? 32 : u < -5.5 && v !== 0 && u > -7 ? 6 : u < 0 ? Math.round(-u) : 0;
const paletteKey = (f, j) => {
  const u = f[j + 9], v = f[j + 10];
  const paint = byte(f[j + 6]) << 16 | byte(f[j + 7]) << 8 | byte(f[j + 8]);
  return paint * 64 + (u > 0 ? 63 : finishOf(u, v));
};
const solid = k => k === 'town' || k === 'centre' || k === 'cloth' || k === 'stock' || k === 'plain';

function buildPalette(source) {
  const count = new Map(), seen = new Set();
  const { scene } = source;
  const use = mesh => {
    if (seen.has(mesh)) return;
    seen.add(mesh);
    const { v } = source.mesh(mesh);
    for (let j = 0; j < v.length; j += 11) { const k = paletteKey(v, j); count.set(k, (count.get(k) ?? 0) + 1); }
  };
  for (const it of scene.items) if (solid(scene.looks[it.look].kind)) use(it.mesh);
  for (const l of scene.labels) if (!l.lamp) count.set(signKey(l), l.loops.length);
  return [...count].sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

/* Vertices: tile position (3 int16), palette row (uint16), finish coordinates (2 int16), normal (2 int8), spare. */
export const clamp16 = x => Math.max(-32767, Math.min(32767, Math.round(x)));
export function octahedral(x, y, z) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let a = x / l, b = z / l;
  if (y < 0) { const c = (1 - Math.abs(b)) * (a < 0 ? -1 : 1), d = (1 - Math.abs(a)) * (b < 0 ? -1 : 1); a = c; b = d; }
  return [Math.round(a * 127), Math.round(b * 127)];
}

/// Collects triangles as packed corners, then welds equal ones.
export class Soup {
  constructor() { this.n = 0; this.data = new Int32Array(4 * 3 * 256); this.bytes = null; }
  corner(a, b, c, d) {
    if (this.n * 4 + 4 > this.data.length) { const big = new Int32Array(this.data.length * 2); big.set(this.data); this.data = big; }
    this.data.set([a, b, c, d], this.n * 4); this.n++;
  }
  weld(mask = [-1, -1, -1, -1]) {
    const size = 1 << Math.ceil(Math.log2(this.n * 2 + 2)), table = new Int32Array(size).fill(-1);
    const out = new Int32Array(this.n * 4), index = new Uint32Array(this.n), d = this.data;
    let count = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * 4, a = d[o] & mask[0], b = d[o + 1] & mask[1], c = d[o + 2] & mask[2], e = d[o + 3] & mask[3];
      let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791) ^ Math.imul(e, 1640531513);
      h ^= h >>> 15; h &= size - 1;
      for (; ;) {
        const t = table[h];
        if (t < 0) { table[h] = count; out.set([a, b, c, e], count * 4); index[i] = count++; break; }
        const q = t * 4;
        if (out[q] === a && out[q + 1] === b && out[q + 2] === c && out[q + 3] === e) { index[i] = t; break; }
        h = h + 1 & size - 1;
      }
    }
    // Triangles that collapsed on the grid draw nothing.
    let k = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      if (a !== b && b !== c && a !== c) { index[k++] = a; index[k++] = b; index[k++] = c; }
    }
    return { vertices: out.slice(0, count * 4), index: index.slice(0, k) };
  }
}
const positions = v => {
  const n = v.length / 4, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    p[i * 3] = (v[i * 4] << 16 >> 16) / UNIT; p[i * 3 + 1] = (v[i * 4] >> 16) / UNIT; p[i * 3 + 2] = (v[i * 4 + 1] << 16 >> 16) / UNIT;
  }
  return p;
};
function groupsBySize(mesh) {
  // Join triangles that touch, then measure each joined part.
  const p = positions(mesh.vertices), n = p.length / 3, parent = new Int32Array(n).map((_, i) => i);
  const find = a => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const at = new Map();
  for (let i = 0; i < n; i++) {
    const k = (Math.round(p[i * 3] * UNIT) + 65536) * 2 ** 34 + (Math.round(p[i * 3 + 1] * UNIT) + 65536) * 2 ** 17 + Math.round(p[i * 3 + 2] * UNIT) + 65536;
    const o = at.get(k); if (o === undefined) at.set(k, i); else parent[find(i)] = find(o);
  }
  const { index } = mesh;
  for (let i = 0; i < index.length; i += 3) { const a = find(index[i]); parent[find(index[i + 1])] = a; parent[find(index[i + 2])] = a; }
  const box = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i); let b = box.get(r); if (!b) box.set(r, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
    for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[i * 3 + k]); b[k + 3] = Math.max(b[k + 3], p[i * 3 + k]); }
  }
  const size = new Map([...box].map(([r, b]) => [r, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2])]));
  const out = new Float32Array(index.length / 3);
  for (let i = 0; i < out.length; i++) out[i] = size.get(find(index[i * 3]));
  return out;
}
const pick = (index, keep) => { const o = []; for (let i = 0; i < index.length; i += 3) if (keep(i / 3)) o.push(index[i], index[i + 1], index[i + 2]); return new Uint32Array(o); };

export function encode(vertices, index) {
  if (!index.length) return null;
  const ix = new Uint32Array(index);
  const [remap, unique] = MeshoptEncoder.reorderMesh(ix, true, true);
  const v = new Int32Array(unique * 4);
  for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) v.set(vertices.subarray(i * 4, i * 4 + 4), remap[i] * 4);
  const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(v.buffer), unique, STRIDE);
  const ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(ix.buffer), ix.length, 4);
  return { v: unique, i: ix.length, vb, ib };
}
// The export numbers rooms as seed (113), height in 5 cm steps (128) and use (16).
// Fewer seeds let all three fit in 16 bits.
function roomCode(v) {
  const slot = Math.floor(v / 113);
  return (v % 113) % 32 + 32 * (slot % 128) + 4096 * Math.min(15, Math.floor(slot / 128));
}
function records(list, stride) {
  // Foliage and windows are plain records. Sorting along a curve keeps them small.
  if (!list.length) return null;
  const n = list.length, raw = new Uint8Array(n * stride);
  const pos = new Float32Array(n * 3);
  list.forEach((r, i) => pos.set(r.p, i * 3));
  const order = MeshoptEncoder.reorderPoints(pos, 3);
  list.forEach((r, i) => raw.set(new Uint8Array(r.b.buffer, r.b.byteOffset, stride), order[i] * stride));
  return { n, vb: MeshoptEncoder.encodeVertexBuffer(raw, n, stride) };
}

/* One thread packs its share of the tiles. */
async function work({ from, share, palette }) {
  await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
  MeshoptSimplifier.useExperimentalFeatures = true;
  const source = new Source(from), { scene } = source;
  const row = new Map(palette.map((k, i) => [k, i]));
  const tiles = new Map();
  const tile = (x, z) => {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE);
    const g = Math.floor(i / GROUP), h = Math.floor(j / GROUP);
    if (((g * 7 + h * 3) % THREADS + THREADS) % THREADS !== share) return null;
    const k = i + ',' + j; let t = tiles.get(k);
    if (!t) tiles.set(k, t = { i, j, x: (i + 0.5) * TILE, z: (j + 0.5) * TILE, solid: new Soup(), near: new Soup(), stock: new Soup(), leaves: [], under: [], crowns: [], windows: [] });
    return t;
  };
  function add(t, soup, c) {
    for (const q of c) {
      const n = octahedral(q[4], q[5], q[6]);
      soup.corner(clamp16((q[0] - t.x) * UNIT) & 65535 | clamp16(q[1] * UNIT) << 16, clamp16((q[2] - t.z) * UNIT) & 65535 | q[3] << 16,
        clamp16(q[7] * UNIT) & 65535 | clamp16(q[8] * UNIT) << 16, n[0] & 255 | (n[1] & 255) << 8);
    }
  }
  for (const it of scene.items) {
    const kind = scene.looks[it.look].kind;
    const m = it.matrix;
    const layer = kind === 'stock' ? 'stock' : it.to < 1e5 ? 'near' : 'solid';
    if (solid(kind)) {
      if (it.from > 0) continue;
      const { v, n } = source.mesh(it.mesh), colour = scene.looks[it.look].colour;
      const lamp = kind === 'plain' && it.name;
      if (lamp) continue;
      for (let i = 0; i < n.length; i += 3) {
        const c = [];
        for (let k = 0; k < 3; k++) {
          const j = n[i + k] * 11, x = v[j], y = v[j + 1], z = v[j + 2], a = v[j + 3], b = v[j + 4], d = v[j + 5];
          const key = paletteKey(v, j), paint = Math.floor(key / 64);
          let u = v[j + 9], w = v[j + 10];
          if (u > 0) { u = 0; w = 0; }                       // ground light coordinates follow from the position
          if (paint >> 8 === (178 << 8 | 172) || paint >> 8 === (116 << 8 | 111)) u = v[j + 8] * 18;   // kerbstone joints
          if (finishOf(v[j + 9], w) === 6) { u = (-v[j + 9] - 6) * 256; }
          c.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], row.get(key),
          m[0] * a + m[4] * b + m[8] * d, m[1] * a + m[5] * b + m[9] * d, m[2] * a + m[6] * b + m[10] * d, u, w]);
        }
        place(c, layer);
      }
    } else if (kind === 'leaves') {
      // Every spray is a rectangle: a centre, two half axes and a tint.
      if (it.from === 75) continue;
      const set = it.from > 0 ? 'crowns' : it.to === 116 ? 'under' : 'leaves';
      const { v } = source.mesh(it.mesh);
      for (let j = 0; j < v.length; j += 44) {
        const p = [0, 1, 2].map(k => (v[j + k] + v[j + 22 + k]) / 2 + m[12 + k]);
        const t = tile(p[0], p[2]); if (!t) continue;
        const b = new Int16Array(10);
        b[0] = clamp16((p[0] - t.x) * UNIT); b[1] = clamp16(p[1] * UNIT); b[2] = clamp16((p[2] - t.z) * UNIT);
        const q = v => Math.min(31, Math.round(Math.min(1, v) * 31));
        b[3] = q(v[j + 6]) << 10 | q(v[j + 7]) << 5 | q(v[j + 8]);
        for (let k = 0; k < 3; k++) {
          b[4 + k] = clamp16((v[j + 11 + k] - v[j + k]) / 2 * 64);
          b[7 + k] = clamp16((v[j + 33 + k] - v[j + k]) / 2 * 64);
        }
        t[set].push({ p, b });
      }
    } else if (kind === 'window') {
      // Two triangles: corner, width and height axes, room number, opening width and height.
      const { v, n } = source.mesh(it.mesh);
      for (let i = 0; i < n.length; i += 3) {
        const p = [0, 0, 0]; const c = [0, 1, 2].map(k => n[i + k] * 11);
        for (const j of c) for (let k = 0; k < 3; k++) p[k] += (v[j + k] + m[12 + k]) / 3;
        const t = tile(p[0], p[2]); if (!t) continue;
        const b = new Int16Array(24);
        c.forEach((j, k) => {
          const o = k * 8, variant = Math.floor(v[j + 10] / 16), n = octahedral(v[j + 3], v[j + 4], v[j + 5]);
          b[o] = clamp16((v[j] + m[12] - t.x) * UNIT); b[o + 1] = clamp16((v[j + 1] + m[13]) * UNIT); b[o + 2] = clamp16((v[j + 2] + m[14] - t.z) * UNIT);
          b[o + 3] = v[j + 8] * 3 * 1000; b[o + 4] = v[j + 6] * 16384; b[o + 5] = v[j + 7] * 16384;
          new Uint16Array(b.buffer)[o + 6] = roomCode(variant); b[o + 7] = n[0] & 255 | (n[1] & 255) << 8;
        });
        t.windows.push({ p, b });
      }
    }
  }
  function place(c, layer) {
    const t = tile((c[0][0] + c[1][0] + c[2][0]) / 3, (c[0][2] + c[1][2] + c[2][2]) / 3);
    const cx = (Math.floor((c[0][0] + c[1][0] + c[2][0]) / 3 / TILE) + 0.5) * TILE, cz = (Math.floor((c[0][2] + c[1][2] + c[2][2]) / 3 / TILE) + 0.5) * TILE;
    // Long ground triangles are cut until they fit the tile's number range.
    if (c.some(q => Math.abs(q[0] - cx) > 63 || Math.abs(q[2] - cz) > 63)) {
      const l = [0, 1, 2].map(i => Math.hypot(c[i][0] - c[(i + 1) % 3][0], c[i][2] - c[(i + 1) % 3][2])), k = l.indexOf(Math.max(...l));
      const a = c[k], b = c[(k + 1) % 3], d = c[(k + 2) % 3], m = a.map((x, i) => i === 3 ? x : (x + b[i]) / 2);
      place([a, m, d], layer); place([m, b, d], layer);
      return;
    }
    if (t) add(t, t[layer], c);
  }
  for (const l of scene.labels) {
    if (l.lamp) continue;
    const { triangles, normal } = lettering(l), r = row.get(signKey(l));
    for (const t of triangles) place(t.map(q => [...q, r, ...normal, 0, 0]), 'near');
  }

  const stats = {};
  const count = (k, part) => { if (!part) return; const s = stats[k] ??= { triangles: 0, vertices: 0, bytes: 0 }; s.triangles += (part.i ?? part.n * 6) / 3; s.vertices += part.v ?? part.n; s.bytes += part.vb.length + (part.ib?.length ?? 0); };
  const done = [];
  for (const t of tiles.values()) {
    const full = t.solid.weld(), sizes = groupsBySize(full);
    const parts = { solid: encode(full.vertices, pick(full.index, i => sizes[i] >= SMALL)) };
    // Small parts and shopfront joinery join one close range layer.
    const nearSoup = t.near, small = pick(full.index, i => sizes[i] < SMALL);
    for (const i of small) nearSoup.corner(...full.vertices.subarray(i * 4, i * 4 + 4));
    const near = nearSoup.weld(); parts.near = encode(near.vertices, near.index);
    const stock = t.stock.weld(); parts.stock = encode(stock.vertices, stock.index);
    // The distant mesh ignores normals and finishes, so more corners can merge.
    const bare = new Soup();
    const large = pick(full.index, i => sizes[i] >= 1.6);
    for (const i of large) bare.corner(...full.vertices.subarray(i * 4, i * 4 + 4));
    const plain = bare.weld([-1, -1, 0, 0]);
    if (plain.index.length) {
      const [ix] = MeshoptSimplifier.simplify(plain.index, positions(plain.vertices), 3, 0, 0.22, ['ErrorAbsolute', 'Prune', 'Permissive']);
      parts.far = encode(plain.vertices, ix);
    }
    for (const k of ['leaves', 'under', 'crowns']) parts[k] = records(t[k], 20);
    parts.windows = records(t.windows, 48);
    for (const k in parts) count(k, parts[k]);
    done.push({ i: t.i, j: t.j, parts });
  }
  return { done, stats };
}

if (!isMainThread) {
  work(workerData).then(r => parentPort.postMessage(r));
} else {
  const [from, to, resources] = process.argv.slice(2);
  fs.mkdirSync(to, { recursive: true });
  const began = Date.now(), say = s => console.log(((Date.now() - began) / 1000).toFixed(1).padStart(6) + ' s  ' + s);
  const source = new Source(from), palette = buildPalette(source);
  say(palette.length + ' paints');
  const results = await Promise.all(Array.from({ length: THREADS }, (_, share) => new Promise((ok, bad) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { from, share, palette }, resourceLimits: { maxOldGenerationSizeMb: 6000 } });
    w.on('message', ok); w.on('error', bad);
  })));
  const total = {};
  for (const r of results) for (const k in r.stats) { const t = total[k] ??= { triangles: 0, vertices: 0, bytes: 0 }; for (const f in t) t[f] += r.stats[k][f]; }
  const { finish } = await import('./finish.mjs');
  for (const k in total) say(`${k.padEnd(8)} ${(total[k].triangles / 1e3 | 0)}k triangles ${(total[k].vertices / 1e3 | 0)}k vertices ${(total[k].bytes / 1e6).toFixed(1)} MB`);
  await finish({ from, to, resources, source, palette, tiles: results.flatMap(r => r.done), say, TILE, UNIT, GROUP, Soup, encode, octahedral, clamp16, byte });
}
