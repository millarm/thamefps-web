// A town bicycle with a basket, and someone to ride it. Everything is made here from simple shapes.
import * as THREE from '../lib/three.module.min.js';
import * as S from './shaders.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; }
  add(g, colour, shine = 0, m = null) {
    g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m);
    const p = g.attributes.position.array, n = g.attributes.normal.array, c = new THREE.Color().setHex(colour, THREE.LinearSRGBColorSpace);
    for (let i = 0; i < p.length; i++) { this.p.push(p[i]); this.n.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) { this.c.push(c.r, c.g, c.b); this.s.push(shine); }
    return this;
  }
  tube(a, b, r, colour, shine = 0, r2 = r, sides = 10) {
    const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), sides, 1);
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1));
    return this.add(g, colour, shine, m);
  }
  path(points, r, colour, shine = 0, n = 24) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n, r, 8), colour, shine); }
  ball(at, size, colour, shine = 0) { return this.add(new THREE.SphereGeometry(1, 20, 14), colour, shine, new THREE.Matrix4().compose(at, new THREE.Quaternion(), typeof size === 'number' ? V(size, size, size) : size)); }
  mesh(look) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('shine', f(this.s, 1));
    const m = new THREE.Mesh(g, look); m.frustumCulled = false; return m;
  }
}
// The bike faces +x, stands on y = 0 and is centred between its wheels.
const R = 0.34, BACK = V(-0.52, R, 0), FRONT = V(0.55, R, 0), CRANK = V(-0.08, 0.29, 0), SEAT = V(-0.29, 0.94, 0), HEAD = V(0.36, 0.84, 0);
const GREEN = 0x1f5c4a, CHROME = 0xb8bec2, DARK = 0x1b1c1e, TAN = 0x8a5a34;

export class Bike {
  constructor(town) {
    this.look = town.make(S.propVertex, S.propFragment); this.shadow = town.make(S.propShadow, S.shadowFragment, {}, false);
    this.root = new THREE.Group(); this.lean = new THREE.Group(); this.root.add(this.lean); this.meshes = [];
    const put = (shape, parent) => { const m = shape.mesh(this.look); parent.add(m); this.meshes.push(m); return m; };
    // Frame
    const f = new Shape(), low = V(0.39, 0.70, 0);
    f.tube(CRANK, SEAT.clone().add(V(0.02, -0.10, 0)), 0.017, GREEN, 0.5).tube(HEAD, low, 0.021, GREEN, 0.5).tube(low, CRANK, 0.019, GREEN, 0.5).path([HEAD.clone().add(V(-0.01, -0.05, 0)), V(0.12, 0.66, 0), V(-0.18, 0.60, 0)], 0.016, GREEN, 0.5);
    for (const z of [-0.055, 0.055]) f.tube(V(CRANK.x, CRANK.y, z * 0.7), V(BACK.x, BACK.y, z), 0.010, GREEN, 0.5).tube(V(-0.215, 0.72, z * 0.4), V(BACK.x, BACK.y, z), 0.008, GREEN, 0.5);
    f.tube(SEAT.clone().add(V(0.02, -0.12, 0)), SEAT.clone().add(V(0, 0.02, 0)), 0.013, CHROME, 0.8);
    f.ball(SEAT.clone().add(V(-0.04, 0.045, 0)), V(0.13, 0.035, 0.085), TAN, 0.15).ball(SEAT.clone().add(V(0.09, 0.04, 0)), V(0.10, 0.028, 0.035), TAN, 0.15);
    for (const z of [-0.05, 0.05]) f.add(new THREE.TorusGeometry(0.022, 0.005, 6, 12), CHROME, 0.7, new THREE.Matrix4().makeTranslation(SEAT.x - 0.08, SEAT.y + 0.005, z));
    const guard = (at, from, to) => { const g = new THREE.TorusGeometry(R + 0.022, 0.026, 6, 26, to - from); g.rotateZ(from); g.scale(1, 1, 0.9); return [g, GREEN, 0.4, new THREE.Matrix4().makeTranslation(at.x, at.y, at.z)]; };
    f.add(...guard(BACK, 0.5, 3.5));
    f.add(new THREE.BoxGeometry(0.34, 0.012, 0.12), DARK, 0.2, new THREE.Matrix4().makeTranslation(-0.55, 0.735, 0));
    for (const z of [-0.055, 0.055]) f.tube(V(-0.42, 0.73, z), V(BACK.x, BACK.y, z), 0.005, CHROME, 0.6).tube(V(-0.68, 0.73, z), V(BACK.x, BACK.y, z), 0.005, CHROME, 0.6);
    f.ball(V(-0.725, 0.70, 0), V(0.018, 0.026, 0.03), 0xc01818, 0.6);
    f.add(new THREE.BoxGeometry(0.40, 0.075, 0.012), GREEN, 0.4, new THREE.Matrix4().makeTranslation(-0.30, 0.315, 0.062));
    put(f, this.lean);
    // Steering: fork, bars, basket, lamp and bell
    this.steer = new THREE.Group(); this.steer.position.copy(HEAD); this.steer.rotation.z = 0; this.lean.add(this.steer);
    const h = new Shape(), at = v => v.clone().sub(HEAD);
    for (const z of [-0.052, 0.052]) h.path([at(V(0.40, 0.68, z * 0.8)), at(V(0.46, 0.52, z)), at(V(FRONT.x, FRONT.y, z))], 0.011, GREEN, 0.5, 10);
    h.tube(at(V(0.40, 0.69, -0.05)), at(V(0.40, 0.69, 0.05)), 0.014, GREEN, 0.5).tube(V(0, -0.02, 0), V(-0.045, 0.20, 0), 0.013, CHROME, 0.8);
    h.path([V(-0.27, 0.19, -0.29), V(-0.16, 0.215, -0.275), V(-0.045, 0.21, -0.13), V(-0.035, 0.20, 0), V(-0.045, 0.21, 0.13), V(-0.16, 0.215, 0.275), V(-0.27, 0.19, 0.29)], 0.0115, CHROME, 0.8, 40);
    for (const z of [-1, 1]) h.tube(V(-0.285, 0.186, 0.291 * z), V(-0.165, 0.215, 0.277 * z), 0.017, TAN, 0.05).tube(V(-0.12, 0.215, 0.25 * z), V(-0.20, 0.185, 0.27 * z), 0.005, CHROME, 0.7);
    h.ball(V(-0.075, 0.245, 0.17), V(0.027, 0.02, 0.027), CHROME, 0.95);
    h.tube(V(0.055, 0.02, 0), V(0.105, 0.02, 0), 0.03, CHROME, 0.8, 0.036).ball(V(0.105, 0.02, 0), V(0.012, 0.034, 0.034), 0xf4efd8, 0.5);
    const wick = 0xa9814f, w = (y, k) => [V(0.07 * 1, y, -0.15 * k), V(0.07 + 0.25 * k, y, -0.15 * k), V(0.07 + 0.25 * k, y, 0.15 * k), V(0.07, y, 0.15 * k)];
    const rings = [[0.075, 0.84], [0.115, 0.88], [0.155, 0.92], [0.195, 0.96], [0.235, 1.0], [0.262, 1.04]];
    for (const [y, k] of rings) { const q = w(y, k); for (let i = 0; i < 4; i++) h.tube(q[i], q[(i + 1) % 4], y > 0.25 ? 0.009 : 0.0065, y > 0.25 ? 0x8c6538 : wick, 0, undefined, 6); }
    const a = w(0.075, 0.84), b = w(0.262, 1.04);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 9; k++) h.tube(a[i].clone().lerp(a[(i + 1) % 4], k / 9), b[i].clone().lerp(b[(i + 1) % 4], k / 9), 0.005, wick, 0, undefined, 5);
    h.add(new THREE.BoxGeometry(0.21, 0.006, 0.25), wick, 0, new THREE.Matrix4().makeTranslation(0.175, 0.075, 0));
    // A loaf and some flowers from the market
    h.add(new THREE.CapsuleGeometry(0.032, 0.2, 4, 10), 0xc58a45, 0.05, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.3, 0, -0.5)).setPosition(0.13, 0.22, 0.07));
    for (let i = 0; i < 11; i++) { const t = i * 2.4, q = V(0.2 + 0.055 * Math.cos(t) * Math.sqrt(i / 11), 0.33 + 0.03 * Math.sin(i * 3), -0.05 + 0.06 * Math.sin(t)); h.tube(V(0.2, 0.12, -0.04), q, 0.003, 0x3d6b2c, 0, undefined, 4).ball(q, 0.014, [0xe9c43a, 0xe7e2ee, 0xc9557a][i % 3]); }
    h.add(...guard(at(FRONT), 0.2, 2.6));
    put(h, this.steer);
    // Wheels
    const wheel = () => {
      const s = new Shape(); s.add(new THREE.TorusGeometry(R - 0.018, 0.018, 8, 40), DARK).add(new THREE.TorusGeometry(R - 0.040, 0.010, 6, 40), CHROME, 0.8);
      s.tube(V(0, 0, -0.045), V(0, 0, 0.045), 0.017, CHROME, 0.7);
      for (let i = 0; i < 28; i++) { const t = i / 28 * Math.PI * 2, k = i % 2 ? 1 : -1; s.tube(V(Math.cos(t + k * 0.5) * 0.02, Math.sin(t + k * 0.5) * 0.02, k * 0.03), V(Math.cos(t) * (R - 0.045), Math.sin(t) * (R - 0.045), 0), 0.0013, CHROME, 0.6, undefined, 3); }
      return s;
    };
    this.back = new THREE.Group(); this.back.position.copy(BACK); this.lean.add(this.back); put(wheel(), this.back);
    this.front = new THREE.Group(); this.front.position.copy(at(FRONT)); this.steer.add(this.front); put(wheel(), this.front);
    // Cranks
    this.crank = new THREE.Group(); this.crank.position.copy(CRANK); this.lean.add(this.crank);
    const c = new Shape(); c.add(new THREE.TorusGeometry(0.082, 0.007, 6, 28), CHROME, 0.7, new THREE.Matrix4().makeTranslation(0, 0, 0.05)).tube(V(0, 0, -0.07), V(0, 0, 0.07), 0.015, CHROME, 0.7);
    for (let i = 0; i < 5; i++) { const t = i * 1.2566; c.tube(V(0, 0, 0.05), V(Math.cos(t) * 0.08, Math.sin(t) * 0.08, 0.05), 0.006, CHROME, 0.7); }
    c.tube(V(0, 0, 0.075), V(0.165, 0, 0.085), 0.010, CHROME, 0.7).tube(V(0, 0, -0.075), V(-0.165, 0, -0.085), 0.010, CHROME, 0.7);
    put(c, this.crank);
    this.pedals = [1, -1].map(() => { const g = new THREE.Group(); this.lean.add(g); put(new Shape().add(new THREE.BoxGeometry(0.095, 0.022, 0.085), DARK), g); return g; });

    // Rider
    this.person = new THREE.Group(); this.lean.add(this.person);
    const COAT = 0x9c4a34, JEANS = 0x35506f, SKIN = 0xd9a283, SHOE = 0x5d3d28;
    const torso = new Shape(); this.torso = new THREE.Group(); this.torso.position.set(-0.30, 1.05, 0); this.torso.rotation.z = -0.27; this.person.add(this.torso);
    torso.ball(V(0, 0.0, 0), V(0.125, 0.12, 0.165), JEANS);
    const spine = [[0.02, 0.118, 0.158], [0.12, 0.112, 0.150], [0.24, 0.122, 0.168], [0.36, 0.128, 0.188], [0.45, 0.112, 0.19], [0.505, 0.075, 0.13], [0.535, 0.055, 0.06]];
    const ring = 20, tri = []; const pt = (k, i) => { const [y, a, b] = spine[k], t = i / ring * Math.PI * 2; return [Math.cos(t) * a, y, Math.sin(t) * b]; };
    for (let k = 0; k < spine.length - 1; k++) for (let i = 0; i < ring; i++) tri.push(...pt(k, i), ...pt(k + 1, i), ...pt(k + 1, i + 1), ...pt(k, i), ...pt(k + 1, i + 1), ...pt(k, i + 1));
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri), 3));
    const nor = []; for (let i = 0; i < tri.length; i += 3) { const l = Math.hypot(tri[i], tri[i + 2]) || 1; nor.push(tri[i] / l, 0.1, tri[i + 2] / l); } g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    torso.add(g, COAT).add(new THREE.TorusGeometry(0.062, 0.022, 8, 20), 0xe2d6bd, 0, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0.005, 0.535, 0));
    torso.ball(V(-0.145, 0.27, 0), V(0.075, 0.17, 0.125), 0x31493d).ball(V(-0.20, 0.20, 0), V(0.04, 0.075, 0.09), 0x3d5a4b);
    for (const z of [-0.09, 0.09]) torso.path([V(-0.11, 0.42, z), V(0.02, 0.50, z * 1.15), V(0.115, 0.38, z * 1.2), V(0.10, 0.2, z * 1.35), V(-0.09, 0.13, z * 1.3)], 0.012, 0x24352d, 0, 16);
    put(torso, this.torso);
    this.head = new THREE.Group(); this.head.position.set(0.02, 0.60, 0); this.head.rotation.z = 0.22; this.torso.add(this.head);
    const head = new Shape(); head.tube(V(-0.005, -0.09, 0), V(0, 0.03, 0), 0.05, SKIN).ball(V(0.012, 0.085, 0), V(0.092, 0.115, 0.078), SKIN).ball(V(0.103, 0.075, 0), V(0.016, 0.02, 0.013), SKIN).ball(V(-0.02, 0.085, 0), V(0.092, 0.115, 0.086), 0x4a3020).ball(V(-0.07, 0.0, 0), V(0.05, 0.07, 0.05), 0x4a3020);
    const helmet = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.53); head.add(helmet, 0xefe9da, 0.45, new THREE.Matrix4().compose(V(-0.008, 0.115, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.1)), V(0.135, 0.112, 0.108)));
    for (const z of [-0.045, 0, 0.045]) head.path([V(0.095, 0.165, z * 0.8), V(0.03, 0.226 - Math.abs(z) * 0.25, z), V(-0.06, 0.222 - Math.abs(z) * 0.25, z), V(-0.125, 0.155, z * 0.8)], 0.008, 0x23343a, 0.2, 12);
    for (const z of [-1, 1]) head.tube(V(0.0, 0.11, 0.088 * z), V(0.045, -0.02, 0.045 * z), 0.004, DARK).ball(V(0.085, 0.10, 0.032 * z), 0.011, 0x2b211c, 0.4);
    put(head, this.head);
    const limb = (len, r1, r2, colour, end) => { const s = new Shape(); s.tube(V(0, 0, 0), V(0, -len, 0), r1, colour, 0, r2, 14).ball(V(0, 0, 0), r1, colour).ball(V(0, -len, 0), r2, colour); end?.(s, len); const g = new THREE.Group(); put(s, g); this.person.add(g); return g; };
    this.legs = [1, -1].map(() => ({ thigh: limb(0.43, 0.078, 0.056, JEANS), shin: limb(0.43, 0.055, 0.043, JEANS), foot: limb(0.001, 0.035, 0.035, SHOE, s => s.ball(V(0.055, -0.03, 0), V(0.125, 0.042, 0.043), SHOE, 0.12).add(new THREE.BoxGeometry(0.24, 0.018, 0.08), 0xd8cfbb, 0, new THREE.Matrix4().makeTranslation(0.053, -0.066, 0))) }));
    this.arms = [1, -1].map(() => ({ upper: limb(0.29, 0.052, 0.043, COAT), fore: limb(0.27, 0.042, 0.032, COAT, (s, l) => s.ball(V(0, -l - 0.035, 0), V(0.034, 0.05, 0.028), SKIN)) }));
    this.angle = 0; this.roll = 0;
  }
  /// Bend a pair of limbs so that they reach from a to b.
  reach(first, second, a, b, l1, l2, bend) {
    const d = b.clone().sub(a), l = Math.min(d.length(), (l1 + l2) * 0.999); d.normalize();
    const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), side = bend.clone().addScaledVector(d, -bend.dot(d)).normalize();
    const mid = a.clone().addScaledVector(d, x).addScaledVector(side, h), aim = (g, from, to) => { g.position.copy(from); g.quaternion.setFromUnitVectors(V(0, -1, 0), to.clone().sub(from).normalize()); };
    aim(first, a, mid); aim(second, mid, a.clone().addScaledVector(d, l));
  }
  pose(s, dt) {
    // s: position, heading, slope, lean, steer, speed, pedalling, tuck
    this.root.position.set(s.x, s.y, s.z); this.root.rotation.set(0, -s.heading, 0); this.root.rotateZ(s.slope);
    this.lean.rotation.x = s.lean; this.steer.rotation.set(0, -s.steer, 0);
    this.roll -= s.speed * dt / R; this.back.rotation.z = this.front.rotation.z = this.roll % (Math.PI * 2);
    this.angle -= s.pedal * dt; this.crank.rotation.z = this.angle;
    const bob = Math.sin(this.angle * 2) * 0.006 * Math.min(1, s.pedal / 4);
    const tuck = s.tuck ?? 0, mix = (a, b) => a + (b - a) * tuck;
    // Tucked, the back lies almost flat, the hands meet at the middle of the bars and the face still looks ahead.
    const hip = V(mix(-0.29, -0.33), 1.03 + bob, 0); this.torso.position.set(mix(-0.30, -0.34), 1.05 + bob, 0); this.torso.rotation.z = mix(-0.27 - 0.10 * s.effort, -1.2); this.torso.rotation.x = -s.lean * 0.25; this.head.rotation.y = -s.steer * mix(0.8, 0.3); this.head.rotation.z = mix(0.22 + 0.10 * s.effort, 1.0);
    this.lean.updateMatrixWorld(); const inv = this.lean.matrixWorld.clone().invert();
    [1, -1].forEach((k, i) => {
      const t = this.angle + (k > 0 ? 0 : Math.PI), pedal = CRANK.clone().add(V(Math.cos(t) * 0.165, Math.sin(t) * 0.165, 0.13 * k));
      const L = this.legs[i];
      let foot = pedal.clone().add(V(-0.045, 0.085, 0)), tilt = -0.12 + 0.16 * Math.sin(t);
      if (s.rest > 0 && k > 0) { foot.lerp(V(-0.16, 0.085, 0.27), s.rest); tilt *= 1 - s.rest; }
      this.pedals[i].position.copy(pedal);
      this.reach(L.thigh, L.shin, hip.clone().add(V(0.02, -0.02, 0.085 * k)), foot, 0.43, 0.43, V(1, 0.3, 0.12 * k));
      L.foot.position.copy(foot); L.foot.rotation.set(0, 0, tilt);
      const hand = V(mix(-0.225, -0.035), mix(0.235, 0.245), mix(0.283, 0.075) * k).applyMatrix4(this.steer.matrixWorld).applyMatrix4(inv);
      const shoulder = V(0.0, 0.455, 0.175 * k).applyMatrix4(this.torso.matrix.compose(this.torso.position, this.torso.quaternion, this.torso.scale));
      this.reach(this.arms[i].upper, this.arms[i].fore, shoulder, hand, 0.29, 0.285, V(-0.15, -1, mix(0.28, 0.45) * k));
    });
    this.root.updateMatrixWorld(true);
  }
  casters() { return this.meshes.filter(m => m.visible).map(m => [m, this.shadow]); }
}
