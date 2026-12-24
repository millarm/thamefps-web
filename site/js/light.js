// Shadow maps for the town, redrawn only when the eye has moved far enough.
import * as THREE from '../lib/three.module.min.js';

export class Shadows {
  constructor(town) {
    this.town = town; const { renderer, quality } = town, u = town.uniforms;
    const target = size => {
      const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RedFormat });
      t.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); t.depthTexture.compareFunction = THREE.LessEqualCompare;
      t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter;
      return t;
    };
    this.near = target(quality.near); this.far = target(quality.far); this.rider = target(512);
    u.uSunNear.value = this.near.depthTexture; u.uSunFar.value = this.far.depthTexture; u.uSunRider.value = this.rider.depthTexture;
    this.camera = new THREE.Camera(); this.last = {};
    for (const t of [this.near, this.far, this.rider]) { renderer.setRenderTarget(t); renderer.clear(); }
    renderer.setRenderTarget(null);
  }
  draw(target, box, list, holder = null) {
    const { town } = this, { renderer, uniforms } = town;
    uniforms.uBox.value.copy(box);
    const shown = [];
    for (const c of town.scene.children) { shown.push(c.visible); c.visible = false; }
    if (holder) holder.visible = true;
    const swapped = [];
    for (const [m, look] of list) { swapped.push([m, m.material]); m.material = look; m.visible = true; }
    const held = [uniforms.uSunNear.value, uniforms.uSunFar.value, uniforms.uSunRider.value];
    uniforms.uSunNear.value = uniforms.uSunFar.value = uniforms.uSunRider.value = null;
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(town.scene, this.camera); renderer.setRenderTarget(null);
    [uniforms.uSunNear.value, uniforms.uSunFar.value, uniforms.uSunRider.value] = held;
    for (const [m, look] of swapped) m.material = look;
    town.scene.children.forEach((c, i) => { c.visible = shown[i]; });
  }
  update(eye, ahead, altitude, bike) {
    const { town } = this, u = town.uniforms, L = town.looks, now = performance.now();
    const x = eye.x + ahead.x * 22, z = eye.z + ahead.z * 22, y = town.height(eye.x, eye.z);
    // The maps are centred where rays through the ground around the eye land.
    const cx = x + 1.38 * y, cz = z - 0.77 * y;
    const cars = [...town.nearCars, ...town.farCars].filter(f => f.list.length).map(f => [f.m, L.shadowCar]);
    const n = u.uNear.value, f = u.uFar.value, low = altitude < 60;
    const stale = town.dirty && now - (this.last.dirty ?? -1e9) > 700;
    if (low && (Math.hypot(cx - n.x, cz - n.y) > 9 || !n.w || stale)) {
      n.set(Math.round(cx * 4) / 4, Math.round(cz * 4) / 4, 56, 1);
      const list = [...cars];
      for (const t of town.tiles.values()) {
        if (Math.abs(t.x + 1.38 * y - n.x) > 130 || Math.abs(t.z - 0.77 * y - n.y) > 120) continue;
        if (t.near) { if (t.near.solid) list.push([t.near.solid, L.shadow]); if (t.near.near) list.push([t.near.near, L.shadow]); for (const k of ['leaves', 'under']) if (t.near[k]) list.push([t.near[k], L.shadowLeaf]); }
        else { if (t.far) list.push([t.far, L.shadow]); if (t.crowns) list.push([t.crowns, L.shadowLeaf]); }
      }
      this.draw(this.near, n, list); if (stale) { town.dirty = false; this.last.dirty = now; }
      return;                                       // one large map each frame at most
    }
    if (!low) n.w = 0;
    const reach = altitude < 60 ? 260 : Math.min(1100, 260 + altitude * 3.2), gx = eye.x + ahead.x * reach * 0.55 + 1.38 * y, gz = eye.z + ahead.z * reach * 0.55 - 0.77 * y;
    if (Math.hypot(gx - f.x, gz - f.y) > f.z * 0.16 || Math.abs(reach - f.z) > f.z * 0.25 || !f.w) {
      f.set(gx, gz, reach, 1);
      const list = [];
      for (const t of town.tiles.values()) if (Math.abs(t.x + 1.38 * y - gx) < reach + 100 && Math.abs(t.z - 0.77 * y - gz) < reach + 100) { if (t.far) list.push([t.far, L.shadow]); if (t.crowns) list.push([t.crowns, L.shadowLeaf]); }
      this.draw(this.far, f, list);
    }
    const r = u.uRider.value;
    const seat = bike.root.position;
    if (bike.root.visible && altitude < 40) { r.set(seat.x + 1.38 * (seat.y + 0.7), seat.z - 0.77 * (seat.y + 0.7), 2.6, 1); this.draw(this.rider, r, bike.casters(), bike.root); } else r.w = 0;
  }
}
