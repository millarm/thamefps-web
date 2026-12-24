// How the bicycle moves: pedalling, steering, hills, kerbs and walls.
export class Ride {
  constructor(town) { this.town = town; this.place(-34, -13, -1.84); }
  /// yaw is the game's: 0 looks north and positive turns left.
  place(x, z, yaw = null) {
    if (yaw !== null) this.heading = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
    this.settle(x, z);
    this.speed = 0; this.steer = 0; this.lean = 0; this.slope = 0; this.pedal = 0; this.effort = 0; this.tuck = 0; this.rest = 1; this.bump = 0; this.y = this.town.height(this.x, this.z, this.deck); this.fall = 0;
    this.travelled ??= 0;
  }
  /// Take the nearest free spot, on the level that the bike faces along.
  settle(x, z) { [this.x, this.z] = this.free(x, z); this.deck = this.town.bridges.chosen(this.x, this.z, this.heading); }
  /// The nearest spot with room for the bike.
  free(x, z) {
    for (let r = 0; r < 60; r += 0.4) for (let k = 0, n = Math.max(1, Math.round(r * 8)); k < n; k++) { const a = k / n * Math.PI * 2, q = [x + r * Math.cos(a), z + r * Math.sin(a)]; if (this.room(...q)) return q; }
    return [x, z];
  }
  room(x, z) { const t = this.town; return t.free(x, z, t.bridges.chosen(x, z, this.heading)) && t.clear(x + 0.4, z) && t.clear(x - 0.4, z) && t.clear(x, z + 0.4) && t.clear(x, z - 0.4); }
  /// The level that the bike keeps when it moves here, or undefined where something is in the way.
  fits(x, z, h) {
    const t = this.town, fx = x + Math.cos(h) * 0.42, fz = z + Math.sin(h) * 0.42;
    const deck = t.bridges.level(this.deck, this.x, this.z, x, z), front = t.bridges.level(deck, x, z, fx, fz);
    return t.free(x, z, deck) && t.free(fx, fz, front) ? deck : undefined;
  }
  /// Height a little way from the bike along its own level.
  rise(x, z) { return this.town.height(x, z, this.town.bridges.level(this.deck, this.x, this.z, x, z)); }
  step(dt, input) {
    const top = input.fast ? 13 : 7.2, want = input.go > 0 ? top * input.go : 0;
    // Hills slow the climb and quicken the descent.
    const c = Math.cos(this.heading), s = Math.sin(this.heading), hf = this.rise(this.x + c * 0.6, this.z + s * 0.6), hb = this.rise(this.x - c * 0.6, this.z - s * 0.6);
    const grade = Math.max(-0.25, Math.min(0.25, (hf - hb) / 1.2)), pull = -9.8 * grade * 0.35;
    if (input.go > 0 && this.speed < want) this.speed += Math.min(want - this.speed, (input.fast ? 4.4 : 3.2) * (1 - 0.55 * this.speed / 14) * dt);
    else if (input.go > 0) this.speed += (want - this.speed) * Math.min(1, dt * 0.8);
    if (input.go < 0) { if (this.speed > 0.15) this.speed = Math.max(0, this.speed - 8.5 * dt); else this.speed = Math.max(-1.4, this.speed - 2.2 * dt); }
    else if (input.go === 0) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (0.42 + 0.035 * this.speed * this.speed * 0.3) * dt);
    if (this.speed > 0.6) this.speed = Math.max(0.6, this.speed + pull * dt);
    const v = Math.abs(this.speed), limit = 0.78 / (1 + v * 0.34);
    this.steer += (input.turn * limit - this.steer) * Math.min(1, dt * (input.turn ? 5 : 8));
    const turn = this.speed * Math.tan(this.steer) / 1.07; this.heading += turn * dt;
    const lean = Math.max(-0.5, Math.min(0.5, Math.atan(this.speed * turn / 9.8)));
    this.lean += (lean - this.lean) * Math.min(1, dt * 7);
    let left = this.speed * dt; const span = Math.sign(left) * 0.12; this.hit = false;
    while (Math.abs(left) > 1e-5) {
      const d = Math.abs(left) > 0.12 ? span : left; left -= d;
      const go = h => { const x = this.x + Math.cos(h) * d, z = this.z + Math.sin(h) * d; const deck = this.fits(x, z, this.speed < 0 ? h + Math.PI : h); if (deck === undefined) return false; this.deck = deck; this.x = x; this.z = z; this.travelled += Math.abs(d); return true; };
      if (go(this.heading)) continue;
      // Glance off walls and kerbside cars along the easier side.
      let slid = false;
      for (const a of [0.2, 0.4, 0.65, 0.95, 1.3]) { const l = go(this.heading - a), r = !l && go(this.heading + a); if (l || r) { this.heading += (l ? -1 : 1) * a * 0.16; this.speed *= 1 - a * 0.045; slid = true; break; } }
      if (!slid) { this.hit = v > 2; this.speed *= -0.12; break; }
    }
    if (!this.town.free(this.x, this.z, this.deck)) this.settle(this.x, this.z);
    const ground = (this.rise(this.x + c * 0.5, this.z + s * 0.5) + this.rise(this.x - c * 0.5, this.z - s * 0.5)) / 2;
    this.bump += ((ground - this.y) - this.bump) * Math.min(1, dt * 20);
    if (ground < this.y - 0.25) { this.fall += 9.8 * dt; this.y = Math.max(ground, this.y - this.fall * dt); } else { this.fall = 0; this.y += (ground - this.y) * Math.min(1, dt * 16); }
    this.slope += (Math.atan(grade) - this.slope) * Math.min(1, dt * 9);
    const push = input.go > 0 && this.speed > -0.1; this.effort += ((push ? (input.fast ? 1 : 0.35) : 0) - this.effort) * Math.min(1, dt * 3);
    // Low over the bars for as long as the rider asks for speed, unless braking or standing.
    const low = input.fast && input.go >= 0 && (push || this.speed > 1.5); this.tuck += ((low ? 1 : 0) - this.tuck) * (1 - Math.exp(-dt * (low ? 5.5 : 4.5)));
    this.pedal += ((push ? Math.max(2.4, Math.min(input.fast ? 9.5 : 7, this.speed * 1.05)) : 0) - this.pedal) * Math.min(1, dt * 6);
    this.rest += ((Math.abs(this.speed) < 0.35 && !push ? 1 : 0) - this.rest) * Math.min(1, dt * 6);
  }
}
