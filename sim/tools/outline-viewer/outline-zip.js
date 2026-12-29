// Minimal dependency-free ZIP reader (stored + deflate) for the outline viewer.
// Uses the browser's built-in DecompressionStream, so no libraries are needed.
(function (root) {
  'use strict';
  async function inflateRaw(bytes) {
    const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(bytes); w.close();
    return new Uint8Array(await new Response(ds.readable).arrayBuffer());
  }
  async function readZip(buffer) {
    const u8 = new Uint8Array(buffer), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Not a ZIP file');
    const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const entries = new Map(), dec = new TextDecoder();
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Bad ZIP directory');
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen)); p += 46 + nlen + xlen + clen;
      if (name.endsWith('/')) continue;
      entries.set(name, async () => {
        const lnlen = dv.getUint16(off + 26, true), lxlen = dv.getUint16(off + 28, true), start = off + 30 + lnlen + lxlen, data = u8.subarray(start, start + csize);
        return method === 0 ? data : method === 8 ? inflateRaw(data) : (() => { throw new Error('Unsupported ZIP method ' + method); })();
      });
    }
    return { names: [...entries.keys()], read: async n => entries.get(n)(), text: async n => new TextDecoder().decode(await entries.get(n)()) };
  }
  root.RobolabZip = { readZip };
})(typeof globalThis !== 'undefined' ? globalThis : this);
