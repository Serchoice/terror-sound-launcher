// Empaqueta el plugin de Stream Deck (carpeta streamdeck/com.sergiomoral.tsl.sdPlugin) en
// vendor/streamdeck/TerrorSoundLauncher.streamDeckPlugin (un .zip con la carpeta dentro). Sin dependencias.
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const root = path.join(__dirname, '..', 'streamdeck'); const name = 'com.sergiomoral.tsl.sdPlugin';
const outDir = path.join(__dirname, '..', 'vendor', 'streamdeck'); fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, 'TerrorSoundLauncher.streamDeckPlugin');
const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else files.push(f); } })(path.join(root, name));
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const parts = []; const central = []; let off = 0;
for (const f of files.sort()) {
  const rel = path.relative(root, f).split(path.sep).join('/'); const data = fs.readFileSync(f); const comp = zlib.deflateRawSync(data); const nm = Buffer.from(rel, 'utf8'); const crc = crc32(data);
  const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26); h.writeUInt16LE(0, 28);
  parts.push(h, nm, comp);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
  central.push(c, nm); off += h.length + nm.length + comp.length;
}
const cd = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
fs.writeFileSync(out, Buffer.concat([...parts, cd, end]));
console.log('Plugin de Stream Deck:', out, files.length, 'archivos');
