// Conversión de formatos que Chromium no reproduce (AC-3 / Dolby Digital, VOB de DVD, DTS, MKV…)
// a FLAC multicanal sin pérdida añadida, guardado en una caché. El 5.1 se conserva:
// cada canal sigue yendo a su altavoz (L R C LFE SL SR).
// © Sergio Moral. Todos los derechos reservados.
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const CONVERT_EXT = /\.(ac3|eac3|ec3|vob|mpg|mpeg|mkv|mka|dts|m2ts|mts|ts|avi|mov|mp4|m4v|wmv|wma|mp2|thd|truehd)$/i;
const needsConversion = (p) => CONVERT_EXT.test(String(p));

function ffmpegPath() {
  let p;
  try { p = require('ffmpeg-static'); } catch { return null; }
  if (!p) return null;
  // Dentro del instalable el binario está fuera del paquete asar.
  p = p.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
  return fs.existsSync(p) ? p : null;
}

const parseTime = (s) => { const m = /(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(s); return m ? (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]) : 0; };

class MediaConverter {
  constructor(cacheDir) { this.cacheDir = cacheDir; this.jobs = new Map(); }
  cacheFile(src) {
    const st = fs.statSync(src);
    const key = crypto.createHash('sha1').update(`${src}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 20);
    return path.join(this.cacheDir, key + '.flac');
  }
  // Devuelve { path, duration, channels, converted } (si ya estaba convertido, al instante).
  convert(src, onProgress = () => {}) {
    if (!needsConversion(src)) return Promise.resolve({ path: src, converted: false });
    const out = this.cacheFile(src);
    const meta = out + '.json';
    if (fs.existsSync(out) && fs.existsSync(meta)) {
      try { return Promise.resolve({ path: out, converted: true, ...JSON.parse(fs.readFileSync(meta, 'utf8')) }); } catch {}
    }
    if (this.jobs.has(out)) return this.jobs.get(out);
    const bin = ffmpegPath();
    if (!bin) return Promise.reject(new Error('No se encuentra el conversor (ffmpeg) para leer este formato.'));
    fs.mkdirSync(this.cacheDir, { recursive: true });
    const tmp = out + '.part.flac';
    const job = new Promise((resolve, reject) => {
      // Primera pista de audio (en un VOB es la pista Dolby 5.1); se descarta el vídeo.
      const args = ['-hide_banner', '-nostdin', '-y', '-i', src, '-map', '0:a:0', '-vn', '-sn', '-dn', '-c:a', 'flac', '-sample_fmt', 's16', '-compression_level', '3', tmp];
      const p = spawn(bin, args, { windowsHide: true });
      let err = '', duration = 0, channels = 0, layout = '';
      p.stderr.on('data', (d) => {
        const s = d.toString(); err = (err + s).slice(-4000);
        if (!duration) { const m = /Duration: (\d+:\d+:\d+\.\d+)/.exec(err); if (m) duration = parseTime(m[1]); }
        if (!channels) {
          const m = /Stream #0:\d+(?:\[[^\]]*\])?(?:\([^)]*\))?: Audio: [^,]+, \d+ Hz, ([^,]+),/.exec(err);
          if (m) { layout = m[1].trim(); channels = /7\.1/.test(layout) ? 8 : /5\.1/.test(layout) ? 6 : /quad|4\.0/.test(layout) ? 4 : /stereo/.test(layout) ? 2 : /mono/.test(layout) ? 1 : (parseInt(layout) || 2); }
        }
        const t = /time=(\d+:\d+:\d+\.\d+)/.exec(s);
        if (t && duration) onProgress(Math.min(1, parseTime(t[1]) / duration));
      });
      p.on('error', (e) => reject(e));
      p.on('close', (code) => {
        if (code !== 0) { try { fs.unlinkSync(tmp); } catch {} return reject(new Error('No se pudo convertir: ' + (err.split('\n').filter(Boolean).pop() || code))); }
        fs.renameSync(tmp, out);
        const info = { duration, channels, layout, source: src };
        fs.writeFileSync(meta, JSON.stringify(info));
        resolve({ path: out, converted: true, ...info });
      });
    }).finally(() => this.jobs.delete(out));
    this.jobs.set(out, job);
    return job;
  }
  clear() { try { fs.rmSync(this.cacheDir, { recursive: true, force: true }); } catch {} }
  size() {
    try { return fs.readdirSync(this.cacheDir).reduce((a, f) => a + fs.statSync(path.join(this.cacheDir, f)).size, 0); } catch { return 0; }
  }
}

module.exports = { MediaConverter, needsConversion, ffmpegPath };
