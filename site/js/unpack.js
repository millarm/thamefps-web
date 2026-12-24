// Fetches one packed file and decodes every part of it, away from the main thread.
import { MeshoptDecoder } from '../lib/meshopt_decoder.mjs';

const inflate = async r => new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
function part(d, at) {
  if (d.ib) {
    const v = new Uint8Array(d.v * 16), wide = d.v > 65535, i = wide ? new Uint32Array(d.i) : new Uint16Array(d.i);
    MeshoptDecoder.decodeVertexBuffer(v, d.v, 16, at(d.vb));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(i.buffer), d.i, wide ? 4 : 2, at(d.ib));
    return { v: new Int16Array(v.buffer), i };
  }
  const stride = d.stride, v = new Uint8Array(d.n * stride);
  MeshoptDecoder.decodeVertexBuffer(v, d.n, stride, at(d.vb));
  return { v: new Int16Array(v.buffer), n: d.n };
}
onmessage = async ({ data: { id, url } }) => {
  try {
    await MeshoptDecoder.ready;
    const r = await fetch(url);
    if (!r.ok) throw Error(r.status + ' for ' + url);
    const b = await inflate(r), n = new DataView(b.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n)));
    const at = ([o, l]) => b.subarray(4 + n + o, 4 + n + o + l), move = [];
    const decode = (d, stride) => { const p = part({ ...d, stride }, at); move.push(p.v.buffer); if (p.i) move.push(p.i.buffer); return p; };
    if (head.tiles) {
      for (const t of head.tiles) for (const k in t) if (t[k].vb) t[k] = decode(t[k], k === 'windows' ? 48 : 20);
    } else {
      const floats = d => { const v = new Float32Array(at(d.v).slice().buffer), i = new Uint32Array(at(d.i).slice().buffer); move.push(v.buffer, i.buffer); return { ...d, v, i }; };
      head.bodies = head.bodies.map(b => ({ near: decode(b.near), far: decode(b.far) }));
      head.water = head.water.map(floats); head.glass = floats(head.glass); head.pictures = head.pictures.map(floats); head.lamps = head.lamps.map(floats);
    }
    postMessage({ id, head }, move);
  } catch (e) { postMessage({ id, error: String(e) }); }
};
