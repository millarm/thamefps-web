// Streams the packed town and draws the right level of detail around the eye.
import * as THREE from '../lib/three.module.min.js';
import * as S from './shaders.js';
import { Bridges } from './bridges.js';

const GLSL = THREE.GLSL3;
const inflate = async r => new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());

export async function get(url) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url); if (r.ok) return r; throw Error(r.status + ' for ' + url); }
    catch (e) { if (i === 3) throw e; await new Promise(f => setTimeout(f, 400 * 2 ** i)); }
  }
}
export const packed = async url => inflate(await get(url));

class Crew {
  // A few workers share the queue. Every job gets three tries.
  constructor(n) {
    this.waiting = new Map(); this.next = 0;
    this.workers = Array.from({ length: n }, () => {
      const w = new Worker(new URL('./unpack.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => { const j = this.waiting.get(data.id); this.waiting.delete(data.id); data.error ? j.bad(Error(data.error)) : j.ok(data.head); };
      w.onerror = e => { for (const j of this.waiting.values()) j.bad(Error(e.message || 'The unpacking worker did not start')); this.waiting.clear(); };
      return w;
    });
  }
  async load(url) {
    for (let i = 0; ; i++) {
      try { return await new Promise((ok, bad) => { const id = this.next++; this.waiting.set(id, { ok, bad }); this.workers[id % this.workers.length].postMessage({ id, url: new URL(url, document.baseURI).href }); }); }
      catch (e) { if (i === 2) throw e; await new Promise(f => setTimeout(f, 700 * 2 ** i)); }
    }
  }
}

function meshGeometry(p) {
  const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(p.v, 8);
  g.setAttribute('a0', new THREE.InterleavedBufferAttribute(b, 4, 0));
  g.setAttribute('a1', new THREE.InterleavedBufferAttribute(b, 4, 4));
  if (p.i) g.setIndex(new THREE.BufferAttribute(p.i, 1)); else g.setDrawRange(0, p.v.length / 8);
  b.onUpload(() => { b.array = null; b.count = p.v ? b.count : 0; });
  return g;
}
const corner = new THREE.BufferAttribute(new Int8Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2), quad = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 2, 3, 0]), 1);
function leafGeometry(p) {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(p.v, 10);
  g.setAttribute('position', corner); g.setIndex(quad);
  g.setAttribute('i0', new THREE.InterleavedBufferAttribute(b, 4, 0));
  g.setAttribute('i1', new THREE.InterleavedBufferAttribute(b, 3, 4));
  g.setAttribute('i2', new THREE.InterleavedBufferAttribute(b, 3, 7));
  g.instanceCount = p.n;
  return g;
}

export class Town {
  constructor(renderer, quality) {
    this.renderer = renderer; this.quality = quality;
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.casters = [];
    this.uniforms = {
      uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uFogEnd: { value: 1000 }, uSky: { value: null },
      uSunNear: { value: null }, uSunFar: { value: null }, uSunRider: { value: null },
      uNear: { value: new THREE.Vector4(0, 0, 56, 0) }, uFar: { value: new THREE.Vector4(0, 0, 260, 0) }, uRider: { value: new THREE.Vector4(0, 0, 3, 0) },
      uShadowSize: { value: new THREE.Vector2(quality.near, quality.far) },
      uPalette: { value: null }, uScan: { value: null }, uRelief: { value: null }, uTurf: { value: null }, uGroundTown: { value: null }, uGroundCentre: { value: null },
      uSpray: { value: null }, uPlates: { value: null }, uReach: { value: quality.reach }, uTile: { value: new THREE.Vector3() }, uSway: { value: 1 }, uBox: { value: new THREE.Vector4() },
    };
    const make = (v, f, o = {}, lit = true) => {
      const m = new THREE.RawShaderMaterial({ glslVersion: GLSL, vertexShader: 'precision highp float;\nprecision highp int;\n' + v, fragmentShader: lit ? S.common + S.surfaceNoise + f : f, uniforms: { ...this.uniforms, ...(o.uniforms ?? {}) }, side: o.side ?? THREE.DoubleSide, defines: o.defines ?? {} });
      for (const k of ['transparent', 'depthWrite', 'blending', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits']) if (k in o) m[k] = o[k];
      return m;
    };
    this.make = make;
    this.looks = {
      solid: make(S.townVertex, S.townFragment), far: make(S.townVertex, S.townFragment, { defines: { FAR: 1 } }),
      leaf: make(S.leafVertex, S.leafFragment), windows: make(S.windowVertex, S.windowFragment, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
      car: make(S.townVertex, S.carFragment, { defines: { CAR: 1 } }),
      water: make(S.plainVertex, S.waterFragment), picture: null,
      glass: make(S.plainVertex, S.glassFragment, { defines: { FULL: 1 }, transparent: true, depthWrite: false, blending: THREE.CustomBlending }),
      shadow: make(S.shadowTown, S.shadowFragment, {}, false), shadowLeaf: make(S.shadowLeaf, S.shadowLeafFragment, {}, false), shadowCar: make(S.shadowTown, S.shadowFragment, { defines: { CAR: 1 } }, false),
    };
    Object.assign(this.looks.glass, { blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.tiles = new Map(); this.files = new Map(); this.loading = 0; this.dirty = true;
    this.crew = new Crew(quality.phone ? 2 : 3);
  }
  /// Everything needed for the view from the air.
  async open(progress) {
    const parts = [], step = (weight, job) => { const p = { weight, done: 0 }; parts.push(p); return job.then(v => { p.done = 1; progress(parts.reduce((t, q) => t + q.done * q.weight, 0) / parts.reduce((t, q) => t + q.weight, 0)); return v; }); };
    const picture = async (url, o = {}) => {
      const b = await (await get(url)).blob(), image = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: o.flip ? 'flipY' : 'none' });
      const t = new THREE.Texture(image); t.flipY = false; t.premultiplyAlpha = false;
      t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (o.gray) t.format = THREE.RedFormat;
      t.generateMipmaps = o.mips ?? true; t.minFilter = t.generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = o.sharp ?? 1;
      t.wrapS = o.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.needsUpdate = true;
      return t;
    };
    this.picture = picture;
    const u = this.uniforms;
    const jobs = [
      step(1, get('data/map.json').then(r => r.json())), step(1, packed('data/palette.bin')), step(2, this.crew.load('data/extra.bin')),
      step(1, picture('data/sky.jpg', { srgb: true, wrap: true, flip: true })), step(2, picture('data/turf.webp', { gray: true })), step(2, picture('data/light-town.webp', { gray: true })),
      step(1, picture('data/light-centre.webp', { gray: true })), step(1, picture('data/spray.webp', { srgb: true, sharp: 2 })), step(1, picture('data/plates.webp', { gray: true })),
      step(6, this.scans()),
      step(4, packed('data/heights.bin')), step(1, packed('data/walk.bin')),
      ...[0, 1, 2, 3].map(q => step(5, this.crew.load(`data/town/far${q}.bin`))),
    ];
    const [map, palette, extra, sky, turf, town, centre, spray, plates, , heights, walk, ...far] = await Promise.all(jobs);
    this.map = map;
    Object.assign(u.uSky, { value: sky }); u.uTurf.value = turf; u.uGroundTown.value = town; u.uGroundCentre.value = centre; u.uSpray.value = spray; u.uPlates.value = plates;
    const rows = new Uint8Array(64 * Math.ceil(map.rows / 64) * 4); rows.set(palette);
    u.uPalette.value = new THREE.DataTexture(rows, 64, rows.length / 256, THREE.RGBAFormat); u.uPalette.value.needsUpdate = true;
    this.readGround(heights, walk);
    for (const [i, j, file] of map.tiles) this.tiles.set(i + ',' + j, { i, j, x: (i + 0.5) * map.tile, z: (j + 0.5) * map.tile, file, far: null, crowns: null, near: null });
    for (const f of far) for (const t of f.tiles) {
      const o = this.tiles.get(t.i + ',' + t.j);
      if (t.far) o.far = this.add(o, meshGeometry(t.far), 'far', t.far);
      if (t.crowns) o.crowns = this.add(o, leafGeometry(t.crowns), 'leaf', t.crowns);
    }
    this.addExtras(extra);
  }
  async scans() {
    const size = this.quality.scan, layers = 12;
    const load = async (kind, size, srgb) => {
      const data = new Uint8Array(size * size * 4 * layers), canvas = new OffscreenCanvas(size, size), c = canvas.getContext('2d', { willReadFrequently: true });
      await Promise.all(Array.from({ length: layers }, async (_, i) => {
        if (kind === 'r' && i === 11) { data.fill(128, i * size * size * 4); return; }   // timber has no relief
        const image = await createImageBitmap(await (await get(`data/scans/${kind}${i}.jpg`)).blob(), { colorSpaceConversion: 'none' });
        c.drawImage(image, 0, 0, size, size); data.set(c.getImageData(0, 0, size, size).data, i * size * size * 4); image.close();
      }));
      const t = new THREE.DataArrayTexture(data, size, size, layers);
      t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = this.quality.phone ? 2 : 6; t.needsUpdate = true;
      return t;
    };
    [this.uniforms.uScan.value, this.uniforms.uRelief.value] = await Promise.all([load('c', size, true), load('r', size / 2, false)]);
  }
  add(t, geometry, look, part) {
    const m = new THREE.Mesh(geometry, this.looks[look]);
    m.matrixAutoUpdate = false; m.visible = false; m.frustumCulled = false;
    const own = this.uniforms.uTile, at = new THREE.Vector3(t.x, 0, t.z);
    m.onBeforeRender = (r, s, c, g, material) => { material.uniforms.uTile.value = at; material.uniformsNeedUpdate = true; };
    let low = 32767, high = -32768; const v = part.v, k = look === 'leaf' ? 10 : 8;
    for (let i = 1; i < v.length; i += k) { if (v[i] < low) low = v[i]; if (v[i] > high) high = v[i]; }
    const pad = look === 'leaf' ? 5 : 24;
    m.userData = { box: new THREE.Box3(new THREE.Vector3(t.x - 40 - pad, low / 512 - 3, t.z - 40 - pad), new THREE.Vector3(t.x + 40 + pad, high / 512 + 3, t.z + 40 + pad)), look };
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(t.x, (low + high) / 1024, t.z), 90);   // for sorting from near to far
    if (look === 'windows') m.renderOrder = 1;
    this.scene.add(m);
    return m;
  }

  readGround(h, w) {
    const g = this.map.heights, d = new Int16Array(h.buffer, h.byteOffset, h.byteLength / 2), out = new Int16Array(d.length);
    for (let i = 0; i < d.length; i++) out[i] = i % g.width ? d[i] + out[i - 1] : i ? d[i] + out[i - g.width] : d[i];
    this.heights = out; this.walk = w; this.bridges = new Bridges(this.map.bridges);
  }
  /// Height of the ground, or of a bridge for someone on its deck.
  height(x, z, deck = null) { return this.bridges.height(deck, x, z, (x, z) => this.ground(x, z)) ?? this.ground(x, z); }
  ground(x, z) {
    const g = this.map.heights, u = Math.max(0, Math.min(g.width - 1.001, x - g.x)), v = Math.max(0, Math.min(g.height - 1.001, z - g.y));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * g.width + i, h = this.heights;
    return ((h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + g.width] * (1 - a) + h[k + g.width + 1] * a) * b) / 100;
  }
  /// Whether a person fits here, on the deck of a bridge or on the ground.
  free(x, z, deck = null) { return this.clear(x, z) && this.bridges.fits(deck, x, z); }
  clear(x, z) {
    const g = this.map.walk, i = Math.round((x - g.x) / g.step), j = Math.round((z - g.y) / g.step);
    if (i < 0 || j < 0 || i >= g.width || j >= g.height) return false;
    const k = j * g.width + i; return (this.walk[k >> 3] >> (k & 7) & 1) === 1;
  }

  addExtras(e) {
    const mesh = (d, look, sizes) => {
      const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(d.v, d.w);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0));
      if (d.w === 8) { g.setAttribute('normal', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(b, 2, 6)); }
      g.setIndex(new THREE.BufferAttribute(d.i, 1)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, look); m.matrixAutoUpdate = false; this.scene.add(m); return m;
    };
    for (const w of e.water) mesh(w, this.looks.water);
    this.shopGlass = mesh(e.glass, this.looks.glass); this.shopGlass.renderOrder = 5;
    for (const p of e.pictures) {
      const look = this.make(S.plainVertex, S.pictureFragment, { defines: { FULL: 1 }, uniforms: { uPicture: { value: null } } }), m = mesh(p, look); m.visible = false;
      this.picture(`data/${p.name}.webp`, { srgb: true, sharp: 4 }).then(t => { look.uniforms.uPicture.value = t; m.visible = true; }, () => { });
    }
    this.lamps = e.lamps.map(l => { const m = mesh(l, this.make(S.plainVertex, S.lampFragment, { uniforms: { uColour: { value: new THREE.Vector3(...l.colour) } } })); m.userData.name = l.name; return m; });
    // Parked cars: twelve bodies up close, three shells further away.
    this.cars = e.cars;
    const fleet = (p, max) => {
      const g = new THREE.InstancedBufferGeometry(), b = new THREE.InterleavedBuffer(p.v, 8);
      g.setAttribute('a0', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('a1', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.setIndex(new THREE.BufferAttribute(p.i, 1));
      const data = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 9), 9); data.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iPlace', new THREE.InterleavedBufferAttribute(data, 4, 0)); g.setAttribute('iTurn', new THREE.InterleavedBufferAttribute(data, 4, 4)); g.setAttribute('iPlate', new THREE.InterleavedBufferAttribute(data, 1, 8));
      g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(); const m = new THREE.Mesh(g, this.looks.car); m.matrixAutoUpdate = false; m.frustumCulled = false; this.scene.add(m); return { m, data, list: [] };
    };
    this.nearCars = e.bodies.map(b => fleet(b.near, 60)); this.farCars = e.bodies.slice(0, 3).map(b => fleet(b.far, e.cars.length));
  }
  parkCars(eye) {
    const reach = this.quality.cars; this.carBall ??= new THREE.Sphere(); this.carSpot ??= new THREE.Vector3();
    for (const f of [...this.nearCars, ...this.farCars]) f.list.length = 0;
    for (const c of this.cars) {
      const d = Math.hypot(c[0] - eye.x, c[2] - eye.z, c[1] - eye.y); if (d > (this.quality.phone ? 450 : 900)) continue;
      // Cars out of view cost as much as those in view. Near ones still cast shadows.
      if (d > 70 && !this.frustum.intersectsSphere(this.carBall.set(this.carSpot.set(c[0], c[1] + 0.8, c[2]), 2.6))) continue;
      const near = this.nearCars[c[7] % 12]; if (d < reach && near.list.length < 60) near.list.push(c); else this.farCars[c[7] % 3].list.push(c);
    }
    for (const f of [...this.nearCars, ...this.farCars]) {
      const a = f.data.array; f.list.forEach((c, i) => { a.set([c[0], c[1], c[2], c[8], c[3], c[4], c[5], c[6], c[7] % 192], i * 9); });
      f.m.geometry.instanceCount = f.list.length; f.m.visible = f.list.length > 0; f.data.needsUpdate = true;
    }
  }

  /// Choose what to load and what to draw.
  update(eye, camera, time, aim = eye) {
    const q = this.quality, u = this.uniforms; u.uEye.value.copy(eye); u.uTime.value = time;
    const low = Math.max(0, eye.y - this.height(eye.x, eye.z) - 12);
    this.frustum ??= new THREE.Frustum(); this.matrix ??= new THREE.Matrix4();
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let best = null, bestRank = 1e9;
    for (const t of this.tiles.values()) {
      const d = Math.hypot(Math.max(0, Math.abs(t.x - eye.x) - 40), Math.max(0, Math.abs(t.z - eye.z) - 40), low);
      t.d = d;
      const f = this.files.get(t.file);
      const wait = Math.hypot(Math.max(0, Math.abs(t.x - aim.x) - 40), Math.max(0, Math.abs(t.z - aim.z) - 40));
      t.wait = wait;
      if (wait < q.solid + 30 && !f) { const rank = wait - (this.frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(t.x, 5, t.z), 60)) ? 25 : 0); if (rank < bestRank) { bestRank = rank; best = t; } }
      const n = t.near, close = n && d < q.solid;
      const show = (m, on) => { if (m) m.visible = on && this.frustum.intersectsBox(m.userData.box); };
      if (n) { show(n.solid, close); show(n.near, d < q.parts); show(n.stock, d < q.parts); show(n.leaves, d < q.leaves); show(n.under, d < q.leaves); show(n.windows, d < q.windows); }
      show(t.far, !close); show(t.crowns, !(n?.leaves && d < q.leaves) && d < 2600);
    }
    if (best && this.loading < 3) this.fetch(best.file);
    if (this.files.size > q.files) this.drop();
    this.parkCars(eye);
    const beat = Math.floor(time) % 40;
    for (const l of this.lamps) { const n = l.userData.name; l.visible = n === 'amber' ? beat > 17 && beat < 21 : /Green|walking/.test(n) ? beat <= 17 : beat >= 21; }
  }
  /// How much of the town around a point is ready, from 0 to 1.
  ready(x, z, r = 90) {
    let all = 0, have = 0;
    for (const t of this.tiles.values()) if (Math.hypot(t.x - x, t.z - z) < r) { all++; if (t.near) have++; }
    return all ? have / all : 1;
  }
  async fetch(name) {
    const f = { ready: false, used: performance.now(), tiles: [] }; this.files.set(name, f); this.loading++;
    try {
      const head = await this.crew.load(`data/town/${name}.bin`);
      for (const p of head.tiles) {
        const t = this.tiles.get(p.i + ',' + p.j), n = {};
        for (const k of ['solid', 'near', 'stock']) if (p[k]) n[k] = this.add(t, meshGeometry(p[k]), 'solid', p[k]);
        for (const k of ['leaves', 'under']) if (p[k]) n[k] = this.add(t, leafGeometry(p[k]), 'leaf', p[k]);
        if (p.windows) n.windows = this.add(t, meshGeometry(p.windows), 'windows', p.windows);
        t.near = n; f.tiles.push(t);
      }
      f.ready = true; this.dirty = true;
    } catch (e) { console.warn(e); setTimeout(() => this.files.delete(name), 8000); }
    this.loading--;
  }
  drop() {
    // Let go of the file that is furthest away.
    let worst = null, far = this.quality.solid + 90;
    for (const [name, f] of this.files) if (f.ready) { const d = Math.min(...f.tiles.map(t => t.wait)); if (d > far) { far = d; worst = name; } }
    if (!worst) return;
    for (const t of this.files.get(worst).tiles) { for (const k in t.near) { this.scene.remove(t.near[k]); t.near[k].geometry.dispose(); } t.near = null; }
    this.files.delete(worst);
  }
}
