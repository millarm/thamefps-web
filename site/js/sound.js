// Tyres, wind, a ticking freewheel and a bell, all made in the browser.
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, out = this.out = c.createGain(); out.gain.value = 0.55; out.connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const layer = (type, f, q) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return { b, g }; };
    this.tyre = layer('bandpass', 380, 0.8); this.wind = layer('lowpass', 420, 0.3); this.last = 0;
  }
  mute(m) { this.on = !m; if (this.out) this.out.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05); }
  update(speed, pedal, travelled) {
    if (!this.ctx) return; const t = this.ctx.currentTime, v = Math.abs(speed);
    this.tyre.g.gain.setTargetAtTime(Math.min(0.10, v * 0.012), t, 0.1); this.tyre.b.frequency.setTargetAtTime(300 + v * 60, t, 0.1);
    this.wind.g.gain.setTargetAtTime(0.012 + Math.min(0.16, v * v * 0.0011), t, 0.2);
    if (pedal < 0.6 && v > 1 && travelled - this.last > 0.16) { this.last = travelled; this.click(0.03, 2600, 0.012); } else if (pedal >= 0.6) this.last = travelled;
  }
  click(gain, f, len) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(this.out); o.start(); o.stop(t + len); }
  bell() {
    if (!this.ctx) return; const c = this.ctx;
    for (const at of [0, 0.13]) for (const [f, a, l] of [[2093, 0.12, 1.1], [4270, 0.05, 0.6], [6400, 0.025, 0.35]]) { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + l); o.connect(g).connect(this.out); o.start(t); o.stop(t + l); }
  }
}
