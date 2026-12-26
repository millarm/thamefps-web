// Thame in a browser: a flight over the town, then a bicycle and every street.
import * as THREE from '../lib/three.module.min.js';
import * as S from './shaders.js';
import { Town } from './town.js';
import { Shadows } from './light.js';
import { Bike } from './bike.js';
import { Ride } from './ride.js';
import { Plan } from './map.js';
import { Sound } from './sound.js';
import { measure } from './metrics.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = t => t * t * (3 - 2 * t);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
const quality = phone
  ? { phone, near: 1024, far: 1024, scan: 512, reach: 1.5, solid: 130, parts: 50, leaves: 75, windows: 65, cars: 14, files: 16, ratio: 1.6, samples: 2 }
  : { phone, near: 2048, far: 2048, scan: 1024, reach: 1, solid: 240, parts: 92, leaves: 130, windows: 110, cars: 34, files: 44, ratio: 1.75, samples: 4 };

function fail(text) { $('cover').classList.add('failed'); $('note').textContent = text; }

async function begin() {
  const metrics = measure();
  const canvas = $('view');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); }
  catch { return fail('This browser has no WebGL 2, which the town needs. A recent Safari, Chrome, Edge or Firefox will do.'); }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false; renderer.shadowMap.enabled = false;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('cover').classList.remove('gone'); fail('The graphics were interrupted. Reload the page to carry on.'); });

  const town = new Town(renderer, quality);
  try { await town.open(p => { $('bar').style.width = Math.round(p * 100) + '%'; $('note').textContent = 'Loading the town, ' + Math.round(p * 100) + '%'; }); }
  catch (e) { console.error(e); return fail('Part of the town did not arrive. Check the connection, then reload the page.'); }
  const bike = new Bike(town), ride = new Ride(town), shadows = new Shadows(town), plan = new Plan(town, $('mini'), $('chart')), sound = new Sound();
  town.scene.add(bike.root);
  const start = plan.roadside(-34, -13, -1.84); ride.place(start.x, start.z, start.yaw);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 7000), eye = new THREE.Vector3(), look = new THREE.Vector3();
  // The picture: scene in linear light, a soft glow, then the film curve.
  const screenGeometry = new THREE.BufferGeometry(); screenGeometry.setDrawRange(0, 3); screenGeometry.boundingSphere = new THREE.Sphere();
  const sheet = (fragment, uniforms) => { const m = new THREE.Mesh(screenGeometry, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;\n' + S.screenVertex, fragmentShader: fragment, uniforms, depthTest: false, depthWrite: false })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return { s, u: uniforms }; };
  const flat = new THREE.Camera(), unproject = new THREE.Matrix4();
  const sky = new THREE.Mesh(screenGeometry, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;\n' + S.screenVertex, fragmentShader: S.common + S.skyFragment, uniforms: { ...town.uniforms, uUnproject: { value: unproject } }, depthWrite: false }));
  sky.frustumCulled = false; sky.renderOrder = 4; town.scene.add(sky);
  const half = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false, ...o });
  let image, g1, g2, scale = 1;
  const bright = sheet(S.brightFragment, { uImage: { value: null }, uStep: { value: new THREE.Vector2() } }), blur = sheet(S.blurFragment, { uImage: { value: null }, uStep: { value: new THREE.Vector2() } });
  const last = sheet(S.finishFragment, { uImage: { value: null }, uGlow: { value: null }, uGlowGain: { value: 1 }, uFade: { value: 1 } });
  function size() {
    const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, quality.ratio);
    renderer.setPixelRatio(r); renderer.setSize(w, h, false);
    const pw = Math.max(2, Math.round(w * r * scale)), ph = Math.max(2, Math.round(h * r * scale));
    for (const t of [image, g1, g2]) t?.dispose();
    image = half(pw, ph, { depthBuffer: true, samples: quality.samples }); g1 = half(pw >> 2 || 1, ph >> 2 || 1); g2 = half(pw >> 2 || 1, ph >> 2 || 1);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', size); size();

  /* Controls */
  const keys = new Set(), stick = { x: 0, y: 0, id: null }, orbit = { yaw: 0, pitch: 0, at: -10 };
  let mode = 'flight', first = false, since = 0, from = null, cruising = false, muted = false;
  const typing = () => !$('atlas').hidden;
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' && typing()) { chart(false); return; }
    if (mode === 'flight') { if ((e.code === 'Enter' || e.code === 'Space') && !$('go').disabled && document.activeElement !== $('go') && document.activeElement !== $('uncount')) { land(); e.preventDefault(); } return; }
    if (typing()) { if (e.code === 'KeyM') chart(false); return; }
    if (/^(Arrow|Space|Key[WASD]|Shift)/.test(e.code)) e.preventDefault();
    keys.add(e.code); if (e.repeat) return;
    if (e.code === 'KeyM') chart(true); if (e.code === 'KeyV') swap(); if (e.code === 'KeyB') sound.bell(); if (e.code === 'KeyR') turnRound(); if (e.code === 'KeyN') hush();
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  const pointers = new Map(), pad = $('pad'), knob = $('knob');
  canvas.addEventListener('pointerdown', e => {
    if (mode !== 'ride') return; canvas.setPointerCapture(e.pointerId);
    const steering = e.pointerType === 'touch' && e.clientX < innerWidth * 0.5 && stick.id === null;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, steering });
    if (steering) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; pad.style.left = e.clientX + 'px'; pad.style.top = e.clientY + 'px'; pad.classList.add('held'); }
  });
  canvas.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId); if (!p) return;
    if (p.steering) { const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, l = Math.hypot(dx, dy), k = l > 56 ? 56 / l : 1; stick.x = dx * k / 56; stick.y = dy * k / 56; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; }
    else { orbit.yaw = clamp(orbit.yaw - (e.clientX - p.x) * 0.0055, -Math.PI, Math.PI); orbit.pitch = clamp(orbit.pitch + (e.clientY - p.y) * 0.004, -0.55, 0.95); orbit.at = performance.now() / 1000; p.x = e.clientX; p.y = e.clientY; }
  });
  const lift = e => { const p = pointers.get(e.pointerId); pointers.delete(e.pointerId); if (p?.steering) { stick.id = null; stick.x = stick.y = 0; pad.classList.remove('held'); pad.style.left = pad.style.top = ''; knob.style.transform = ''; } };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  const fast = $('fast'); for (const [t, on] of [['pointerdown', 1], ['pointerup', 0], ['pointercancel', 0], ['pointerleave', 0]]) fast.addEventListener(t, e => { e.preventDefault(); fast.classList.toggle('held', !!on); });
  function read() {
    const k = c => keys.has(c); let go = 0, turn = 0;
    if (k('KeyW') || k('ArrowUp')) go = 1; if (k('KeyS') || k('ArrowDown') || k('Space')) go = -1;
    if (k('KeyA') || k('ArrowLeft')) turn -= 1; if (k('KeyD') || k('ArrowRight')) turn += 1;
    let quick = k('ShiftLeft') || k('ShiftRight') || fast.classList.contains('held');
    if (stick.id !== null) { if (stick.y < -0.12) go = Math.min(1, -stick.y * 1.25); else if (stick.y > 0.45) go = -1; const x = stick.x; turn = Math.abs(x) < 0.1 ? 0 : Math.sign(x) * ((Math.abs(x) - 0.1) / 0.9) ** 1.3; }
    else if (quick && go === 0 && fast.classList.contains('held')) go = 1;
    const p = navigator.getGamepads?.()[0]; if (p) { const x = p.axes[0]; if (Math.abs(x) > 0.15) turn = x; const a = p.buttons[7]?.value ?? 0, b = p.buttons[6]?.value ?? 0; if (a > 0.05) go = a; if (b > 0.05) go = -1; quick ||= p.buttons[0]?.pressed; if (Math.abs(p.axes[2]) > 0.15) { orbit.yaw -= p.axes[2] * 0.04; orbit.at = performance.now() / 1000; } }
    return { go, turn, fast: quick };
  }
  const swap = () => { first = !first; $('seat').setAttribute('aria-pressed', first); $('seat').textContent = first ? 'Chase view' : 'Saddle view'; orbit.yaw = orbit.pitch = 0; };
  const turnRound = () => { ride.heading += Math.PI; ride.speed = 0; };
  const hush = () => { muted = !muted; sound.mute(muted); $('hush').textContent = muted ? 'Sound on' : 'Sound off'; };
  const chart = on => { $('atlas').hidden = !on; keys.clear(); if (on) { $('where').textContent = 'Choose a place, or press anywhere on the map.'; plan.open(ride); $('close').focus(); } else canvas.focus(); };
  $('mini').addEventListener('click', () => chart(true)); $('maps').addEventListener('click', () => chart(true)); $('close').addEventListener('click', () => chart(false));
  $('seat').addEventListener('click', swap); $('bell').addEventListener('click', () => sound.bell()); $('hush').addEventListener('click', hush); $('turn').addEventListener('click', turnRound);
  const big = $('chart'), grips = new Map(); let moved = 0, pinch = 0;
  big.addEventListener('pointerdown', e => { big.setPointerCapture(e.pointerId); grips.set(e.pointerId, [e.clientX, e.clientY]); if (grips.size === 1) moved = 0; pinch = 0; });
  big.addEventListener('pointermove', e => {
    const g = grips.get(e.pointerId); if (!g) return; const dx = e.clientX - g[0], dy = e.clientY - g[1]; g[0] = e.clientX; g[1] = e.clientY; moved += Math.hypot(dx, dy);
    const v = plan.view(); if (grips.size === 2) { const [a, b] = [...grips.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) plan.zoom = clamp(plan.zoom * l / pinch, 1, 9); pinch = l; moved = 99; }
    plan.cx -= dx * v.k / v.f / grips.size; plan.cz -= dy * v.k / v.f / grips.size; plan.draw(ride);
  });
  big.addEventListener('pointerup', e => { grips.delete(e.pointerId); if (moved < 8) { const b = big.getBoundingClientRect(); travel(...plan.at(e.clientX - b.left, e.clientY - b.top)); } });
  big.addEventListener('pointercancel', e => grips.delete(e.pointerId));
  big.addEventListener('wheel', e => { e.preventDefault(); const b = big.getBoundingClientRect(), a = plan.at(e.clientX - b.left, e.clientY - b.top); plan.zoom = clamp(plan.zoom * Math.exp(-e.deltaY * 0.0015), 1, 9); const c = plan.at(e.clientX - b.left, e.clientY - b.top); plan.cx += a[0] - c[0]; plan.cz += a[1] - c[1]; plan.draw(ride); }, { passive: false });
  for (const s of [...town.map.stops].sort((a, b) => a.name.localeCompare(b.name))) { const b = document.createElement('button'); b.textContent = s.name; b.addEventListener('click', () => travel(s.x, s.y, s.yaw, s.name)); $('stops').append(b); }
  let veil = 0, going = null;
  function travel(x, z, yaw = null, place = 'A press on the map') {
    const to = yaw === null ? plan.roadside(x, z) : { x, z, yaw }, spot = ride.free(to.x, to.z);
    if (!town.clear(...spot)) { $('where').textContent = 'There is no road to ride there. Choose somewhere nearer the town.'; return; }
    chart(false); going = to; metrics.event('place chosen', { place });
  }

  /* The camera */
  const chase = { yaw: 0, dist: 4.1, y: null };
  function behind(dt, time) {
    if (time - orbit.at > 2.2 && pointers.size === 0 && Math.abs(ride.speed) > 1) { orbit.yaw *= Math.exp(-dt * 2.2); orbit.pitch *= Math.exp(-dt * 2.2); }
    const h = ride.heading;
    if (first) {
      const c = Math.cos(h), s = Math.sin(h), a = h - orbit.yaw - ride.steer * 0.25, p = -0.34 - orbit.pitch * 0.8 + ride.slope * 0.5;
      const ahead = -0.26 + 0.34 * ride.tuck; eye.set(ride.x + c * ahead + s * -ride.lean * 0.9, ride.y + 1.62 - 0.17 * ride.tuck, ride.z + s * ahead + c * ride.lean * 0.9);
      look.set(eye.x + Math.cos(a) * Math.cos(p), eye.y + Math.sin(p), eye.z + Math.sin(a) * Math.cos(p)); chase.yaw = h; chase.y = null; return;
    }
    let d = h - chase.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); chase.yaw += d * Math.min(1, dt * 3.4);
    const a = chase.yaw - orbit.yaw, up = 0.20 - 0.05 * ride.tuck + orbit.pitch, want = 3.9 + Math.abs(ride.speed) * 0.09;
    // Stay on the near side of walls, and on the same level of a bridge.
    const level = (x, z) => town.bridges.level(ride.deck, ride.x, ride.z, x, z), seen = r => { const x = ride.x - Math.cos(a) * r * Math.cos(up), z = ride.z - Math.sin(a) * r * Math.cos(up); return town.free(x, z, level(x, z)); };
    let room = want; for (let r = 0.6; r <= want; r += 0.3) if (!seen(r) && !seen(r + 0.4) && !seen(r + 0.8)) { room = Math.max(1.5, r - 0.3); break; }
    chase.dist += (room - chase.dist) * Math.min(1, dt * (room < chase.dist ? 12 : 1.8));
    const base = ride.y + 1.28; chase.y = chase.y === null ? base : chase.y + (base - chase.y) * Math.min(1, dt * 9);
    const l = chase.dist; eye.set(ride.x - Math.cos(a) * Math.cos(up) * l, chase.y + Math.sin(up) * l, ride.z - Math.sin(a) * Math.cos(up) * l);
    const deck = level(eye.x, eye.z); if (!deck) eye.y = Math.min(eye.y, town.bridges.ceiling(eye.x, eye.z) - 0.3);
    eye.y = Math.max(eye.y, town.height(eye.x, eye.z, deck) + 0.35);
    look.set(ride.x + Math.cos(a) * 1.3, chase.y - 0.02, ride.z + Math.sin(a) * 1.3);
  }
  let air = 0.4;
  function above(dt) { air += dt * (calm ? 0 : 0.035); const r = 430 + 90 * Math.sin(air * 0.7), h = 205 + 45 * Math.sin(air * 0.9 + 1); eye.set(-60 + Math.cos(air) * r, h, -20 + Math.sin(air) * r * 0.85); look.set(-60 - Math.cos(air) * 60, 0, -20 - Math.sin(air) * 60); }
  function land() { if (mode !== 'flight') return; metrics.event('ride started', { phone }); sound.start(); mode = 'landing'; since = 0; from = { eye: eye.clone(), look: look.clone() }; $('cover').classList.add('gone'); chase.yaw = ride.heading; canvas.focus(); }
  $('go').addEventListener('click', land);

  let previous = performance.now(), slow = 0, frames = 0, spent = 0, clock = 0, hudAt = 0, named = '';
  const ahead = new THREE.Vector3(), aim = { x: 0, z: 0 };
  function draw(dt) {
    clock += dt; since += dt;
    if (going) { veil = Math.min(1, veil + dt * 5); if (veil === 1) { ride.place(going.x, going.z, going.yaw); chase.yaw = ride.heading; chase.y = null; orbit.yaw = orbit.pitch = 0; going = null; hold = clock + 6; } }
    else if (veil > 0 && (clock > hold || town.ready(ride.x, ride.z, 70) === 1)) veil = Math.max(0, veil - dt * 3);
    if (mode === 'ride' && !typing()) ride.step(dt, going || veil > 0.5 ? { go: 0, turn: 0 } : read());
    bike.pose(ride, dt);
    if (mode === 'flight') above(dt);
    else {
      behind(dt, performance.now() / 1000);
      if (mode === 'landing') {
        const t = clamp(since / (calm ? 0.01 : 6), 0, 1), e = ease(t), to = { eye: eye.clone(), look: look.clone() };
        // Come down in a curve that levels out behind the bike.
        const h = ride.heading, mid = new THREE.Vector3(ride.x - Math.cos(h) * 75, ride.y + 34, ride.z - Math.sin(h) * 75);
        eye.copy(from.eye).multiplyScalar((1 - e) ** 2).addScaledVector(mid, 2 * e * (1 - e)).addScaledVector(to.eye, e * e); look.copy(from.look).lerp(to.look, ease(Math.min(1, t * 1.5)));
        if (t === 1) { mode = 'ride'; document.body.classList.add('riding'); hint(); }
      }
    }
    const altitude = eye.y - town.height(eye.x, eye.z);
    camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(look);
    if (first && mode === 'ride') camera.rotateZ(-ride.lean * 0.35);
    camera.near = altitude > 40 ? 3 : first ? 0.12 : 0.2; camera.fov = (innerWidth < innerHeight ? 74 : 60) + (mode === 'ride' ? Math.min(9, Math.abs(ride.speed) * 0.7) : 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    town.uniforms.uFogEnd.value = 1100 + Math.min(4200, Math.max(0, altitude - 12) * 22);
    camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize();
    bike.head.visible = bike.torso.visible = !(first && mode === 'ride');
    aim.x = mode === 'ride' ? eye.x : ride.x; aim.z = mode === 'ride' ? eye.z : ride.z;
    town.update(eye, camera, clock, aim);
    shadows.update(eye, ahead, altitude, bike);
    unproject.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    renderer.info.reset();
    renderer.setRenderTarget(image); renderer.clear(); renderer.render(town.scene, camera);
    const pass = (s, input, target, x, y) => { s.u.uImage.value = input.texture; s.u.uStep.value.set(x, y); renderer.setRenderTarget(target); renderer.render(s.s, flat); };
    pass(bright, image, g1, 1 / image.width, 1 / image.height); pass(blur, g1, g2, 1 / g1.width, 0); pass(blur, g2, g1, 0, 1 / g1.height); pass(blur, g1, g2, 2.4 / g1.width, 0); pass(blur, g2, g1, 0, 2.4 / g1.height);
    last.u.uImage.value = image.texture; last.u.uGlow.value = g1.texture; last.u.uFade.value = 1 - veil; renderer.setRenderTarget(null); renderer.render(last.s, flat);
    sound.update(mode === 'ride' ? ride.speed : 0, ride.pedal, ride.travelled);
    if (clock - hudAt > 0.2 && mode === 'ride') {
      hudAt = clock; plan.corner(ride); $('speed').textContent = Math.round(Math.abs(ride.speed) * 2.237);
      const { name: s, gap } = plan.street(ride.x, ride.z); metrics.ride(ride.travelled, gap < 6 ? s : null); if (s && s !== named) { named = s; $('plate').textContent = s; $('plate').classList.remove('new'); void $('plate').offsetWidth; $('plate').classList.add('new'); }
    }
  }
  let hold = 0;
  function hint() { if (phone || matchMedia('(pointer: coarse)').matches) { $('hint').textContent = 'Drag on the left to ride and steer. Drag on the right to look around.'; } $('hint').classList.add('shown'); setTimeout(() => $('hint').classList.remove('shown'), 9000); }
  function frame(now) {
    if (!stopped) requestAnimationFrame(frame);
    const real = (now - previous) / 1000; previous = now; draw(clamp(real, 0.001, 0.05));
    // Lower the resolution when the picture falls behind, and raise it again when there is time to spare.
    if (document.hidden || real > 0.5) return; spent += real; frames++;
    if (spent > 1.6) { const ms = spent / frames * 1000; slow = ms > 24 ? slow + 1 : ms < 15 ? slow - 1 : 0; if (slow >= 2 && scale > 0.55) { scale = Math.max(0.55, scale * 0.85); slow = 0; size(); } else if (slow <= -8 && scale < 1) { scale = Math.min(1, scale * 1.12); slow = 0; size(); } spent = frames = 0; }
  }
  let stopped = location.hash === '#still';
  $('note').textContent = 'Every street of Thame, ready to ride'; $('bar').parentElement.hidden = true; $('go').disabled = false; $('go').hidden = false; $('cover').classList.add('ready');
  metrics.event('town loaded', { seconds: Math.round(performance.now() / 1000), phone });
  addEventListener('visibilitychange', () => { if (sound.ctx) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });
  if (stopped) window.thame = { draw, town, ride, bike, camera, eye, look, renderer, plan, orbit, swap, land, chart, keys, shadows, set: (m, a) => { mode = m; since = 0; if (a !== undefined) air = a; if (m === 'ride') { $('cover').classList.add('gone'); document.body.classList.add('riding'); chase.yaw = ride.heading; chase.y = null; } } };
  requestAnimationFrame(frame);
}
begin().catch(e => { console.error(e); fail('Something went wrong while starting. Reload the page to try again.'); });
