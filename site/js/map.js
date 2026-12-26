// The town plan: a small one in the corner, and a large one to travel by.
export class Plan {
  constructor(town, small, large) {
    this.town = town; this.small = small; this.large = large; this.zoom = 1; this.cx = 0; this.cz = 0;
    const m = town.map; this.named = m.roads.filter(r => r.n);
    const scale = this.scale = town.quality.phone ? 1 : 1.4, w = this.w = 3100, h = this.h = 2400, sheet = this.sheet = document.createElement('canvas');
    sheet.width = w * scale; sheet.height = h * scale;
    const c = sheet.getContext('2d'); c.scale(scale, scale); c.translate(1550, 1100);
    c.fillStyle = '#dfe3c6'; c.fillRect(-1550, -1100, w, h);
    const trace = p => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i] / 10, p[i + 1] / 10); };
    c.fillStyle = '#b9cf97'; for (const p of m.greens) { trace(p); c.fill(); }
    c.strokeStyle = '#7fb0c9'; c.lineWidth = 5; c.lineJoin = c.lineCap = 'round'; for (const p of m.streams) { trace(p); c.stroke(); }
    c.strokeStyle = '#a7a28f'; for (const r of m.roads) { trace(r.p); c.lineWidth = Math.max(3.5, r.w) + 2; c.stroke(); }
    c.strokeStyle = '#ffffff'; for (const r of m.roads) { trace(r.p); c.lineWidth = Math.max(3.5, r.w); c.stroke(); }
    c.fillStyle = '#b5674c'; for (const p of m.buildings) { trace(p); c.closePath(); c.fill(); }
  }
  /// The street under the wheels, or the nearest one within reach, and how far its carriageway is.
  street(x, z) {
    let best = null, near = 22;
    for (const r of this.named) {
      const p = r.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i] / 10, az = p[i + 1] / 10, dx = p[i + 2] / 10 - ax, dz = p[i + 3] / 10 - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(x - ax - t * dx, z - az - t * dz) - r.w * 0.3; if (d < near) { near = d; best = r.n; }
      }
    }
    return { name: best, gap: near };
  }
  /// Where to set the bike down for a press on the map: on the nearest road, on the left, facing along it.
  roadside(x, z, facing = null) {
    let best = { x, z, yaw: facing }, near = 90;
    for (const r of this.town.map.roads) {
      const p = r.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i] / 10, az = p[i + 1] / 10, l = Math.hypot(p[i + 2] / 10 - ax, p[i + 3] / 10 - az); if (l < 0.5) continue;
        let dx = p[i + 2] / 10 - ax, dz = p[i + 3] / 10 - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), qx = ax + t * dx, qz = az + t * dz, d = Math.hypot(x - qx, z - qz);
        if (d < near) { if (facing !== null && -Math.sin(facing) * dx - Math.cos(facing) * dz < 0) { dx = -dx; dz = -dz; } const off = r.w * 0.22; near = d; best = { x: qx + dz / l * off, z: qz - dx / l * off, yaw: Math.atan2(-dx, -dz) }; }
      }
    }
    return best;
  }
  arrow(c, x, y, heading, size) {
    c.save(); c.translate(x, y); c.rotate(heading); c.beginPath(); c.moveTo(size, 0); c.lineTo(-size * 0.75, size * 0.72); c.lineTo(-size * 0.4, 0); c.lineTo(-size * 0.75, -size * 0.72); c.closePath();
    c.fillStyle = '#123f33'; c.strokeStyle = '#fff'; c.lineWidth = size * 0.3; c.lineJoin = 'round'; c.stroke(); c.fill(); c.restore();
  }
  corner(ride) {
    const k = Math.min(2, devicePixelRatio || 1), box = this.small, s = Math.round(box.clientWidth * k); if (!s) return;
    if (box.width !== s) box.width = box.height = s;
    const c = box.getContext('2d'), metres = 260, f = s / metres;
    c.fillStyle = '#dfe3c6'; c.fillRect(0, 0, s, s); c.save(); c.translate(s / 2, s / 2); c.scale(f / this.scale, f / this.scale); c.translate(-(ride.x + 1550) * this.scale, -(ride.z + 1100) * this.scale); c.drawImage(this.sheet, 0, 0); c.restore();
    this.arrow(c, s / 2, s / 2, ride.heading, 8 * k);
  }
  view() { const k = Math.min(2, devicePixelRatio || 1), b = this.large, w = b.clientWidth * k, h = b.clientHeight * k; return { k, w, h, f: Math.min(w / this.w, h / this.h) * this.zoom }; }
  open(ride) { this.zoom = innerWidth < 700 ? 3.2 : 1.7; this.cx = ride.x; this.cz = ride.z; this.draw(ride); }
  hold() { const { w, h, f } = this.view(), mx = Math.max(0, this.w / 2 - w / f / 2), mz = Math.max(0, this.h / 2 - h / f / 2); this.cx = Math.max(-mx, Math.min(mx, this.cx)); this.cz = Math.max(100 - mz, Math.min(100 + mz, this.cz)); }
  draw(ride) {
    this.hold(); const { k, w, h, f } = this.view(), b = this.large; b.width = w; b.height = h;
    const c = b.getContext('2d'); c.fillStyle = '#dfe3c6'; c.fillRect(0, 0, w, h);
    const X = x => (x - this.cx) * f + w / 2, Z = z => (z - this.cz) * f + h / 2; c.imageSmoothingQuality = 'high'; c.drawImage(this.sheet, X(-1550), Z(-1100), this.w * f, this.h * f);
    c.font = `600 ${12.5 * k}px Cabin, "Gill Sans", sans-serif`; c.textBaseline = 'middle'; const taken = [];
    for (const s of this.town.map.stops) {
      const x = X(s.x), y = Z(s.y), t = c.measureText(s.name).width; if (x < 0 || y < 0 || x > w || y > h) continue;
      c.beginPath(); c.arc(x, y, 4.5 * k, 0, 7); c.fillStyle = '#c03f2b'; c.fill(); c.lineWidth = 1.6 * k; c.strokeStyle = '#fff'; c.stroke();
      const r = [x + 8 * k, y - 8 * k, t, 16 * k]; if (r[0] + t > w || taken.some(q => r[0] < q[0] + q[2] && q[0] < r[0] + r[2] && r[1] < q[1] + q[3] && q[1] < r[1] + r[3])) continue; taken.push(r);
      c.lineWidth = 3.5 * k; c.strokeStyle = 'rgba(255,255,255,.92)'; c.strokeText(s.name, r[0], y); c.fillStyle = '#1c2a24'; c.fillText(s.name, r[0], y);
    }
    this.arrow(c, X(ride.x), Z(ride.z), ride.heading, 11 * k);
  }
  at(px, py) { const { k, w, h, f } = this.view(); return [(px * k - w / 2) / f + this.cx, (py * k - h / 2) / f + this.cz]; }
}
