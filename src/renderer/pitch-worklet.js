// Cambio de tono en directo (para la voz del micrófono): dos cabezas de lectura sobre una línea de retardo
// que se cruzan con ventanas triangulares. Añade unos 15–30 ms de retardo según el tono.
class PitchShift extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'ratio', defaultValue: 1, minValue: 0.25, maxValue: 4 }]; }
  constructor() { super(); this.N = 8192; this.buf = new Float32Array(this.N); this.w = 0; this.phase = 0; this.W = 1536; }
  read(pos) { const N = this.N; pos = ((pos % N) + N) % N; const i = Math.floor(pos), f = pos - i; return this.buf[i] * (1 - f) + this.buf[(i + 1) % N] * f; }
  process(inputs, outputs, params) {
    const inp = inputs[0] && inputs[0][0]; const outs = outputs[0]; if (!outs || !outs[0]) return true;
    const out = outs[0]; const r = params.ratio[0]; const W = this.W;
    for (let i = 0; i < out.length; i++) {
      const x = inp ? inp[i] : 0; this.buf[this.w] = x;
      if (Math.abs(r - 1) < 1e-3) out[i] = x;
      else {
        this.phase += (1 - r) / W; if (this.phase >= 1) this.phase -= 1; if (this.phase < 0) this.phase += 1;
        const p1 = this.phase, p2 = (this.phase + 0.5) % 1;
        out[i] = this.read(this.w - p1 * W) * (1 - Math.abs(2 * p1 - 1)) + this.read(this.w - p2 * W) * (1 - Math.abs(2 * p2 - 1));
      }
      this.w = (this.w + 1) % this.N;
    }
    for (let c = 1; c < outs.length; c++) outs[c].set(out);
    return true;
  }
}
registerProcessor('tsl-pitch', PitchShift);
