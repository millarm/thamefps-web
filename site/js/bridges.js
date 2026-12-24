// Bridges where one road crosses another way. The height map holds only the
// lower level, so the deck above it is worked out here.
//
// Across is measured from the middle of the road and along from the crossing,
// both parallel to the two ways, which do not meet at a right angle.
class Bridge {
  constructor(b) {
    Object.assign(this, b);
    const [rx, rz] = b.road, [tx, tz] = b.trail, k = tx * rz - tz * rx;
    this.ax = rz; this.az = -rx; this.sx = tx / k; this.sz = tz / k;
  }
  local(x, z) {
    const qx = x - this.x, qz = z - this.z, across = qx * this.ax + qz * this.az;
    return [across, (qx - this.sx * across) * this.road[0] + (qz - this.sz * across) * this.road[1]];
  }
  at(across, along) { return [this.x + this.sx * across + this.road[0] * along, this.z + this.sz * across + this.road[1] * along]; }
  covers([across, along]) { return Math.abs(across) < this.half + 0.45 && along >= this.north && along <= this.south; }
  beyond([, along]) { return along < this.north || along > this.south; }
  top([across]) { return this.deck + (Math.abs(across) > this.half - this.path ? this.kerb : this.surface); }
}

const RAMP = 2, BODY = 0.42;

export class Bridges {
  constructor(list = []) { this.all = list.map(b => new Bridge(b)); }
  under(x, z) { return this.all.find(b => Math.hypot(x - b.x, z - b.z) < 25 && b.covers(b.local(x, z))) ?? null; }
  /// The deck that is under the wheels after moving here, or null for the lower level.
  /// Only the two ends of the road lead onto a deck.
  level(deck, x0, z0, x, z) { const b = this.under(x, z); return b && (deck === b || b.beyond(b.local(x0, z0))) ? b : null; }
  /// Whether a person fits between the parapets, or between the walls below.
  fits(deck, x, z) {
    const b = this.under(x, z); if (!b) return true;
    const [across, along] = b.local(x, z);
    return deck === b ? Math.abs(across) < b.half - BODY : Math.abs(along - b.middle) <= b.radius - BODY;
  }
  /// The deck for someone set down here, by which of the two ways they face.
  chosen(x, z, heading) {
    const b = this.under(x, z); if (!b) return null;
    const c = Math.cos(heading), s = Math.sin(heading);
    return Math.abs(c * b.road[0] + s * b.road[1]) > Math.abs(c * b.trail[0] + s * b.trail[1]) ? b : null;
  }
  /// Height of the deck, or of the road just before it, where the coarse
  /// height map already falls away into the cutting. Otherwise null.
  height(deck, x, z, ground) {
    if (deck) return deck.top(deck.local(x, z));
    for (const b of this.all) {
      if (Math.hypot(x - b.x, z - b.z) > 25) continue;
      const q = b.local(x, z), off = Math.max(b.north - q[1], q[1] - b.south);
      if (off <= 0 || off >= RAMP || Math.abs(q[0]) > b.half + 0.45) continue;
      const far = ground(...b.at(q[0], q[1] < b.north ? b.north - RAMP : b.south + RAMP));
      return b.top(q) + (far - b.top(q)) * off / RAMP;
    }
    return null;
  }
  /// The underside of the arch above a place on the lower level.
  ceiling(x, z) {
    const b = this.under(x, z); if (!b) return Infinity;
    const t = (b.local(x, z)[1] - b.middle) / b.radius;
    return b.spring + (b.crown - b.spring) * Math.sqrt(Math.max(0, 1 - t * t));
  }
}
