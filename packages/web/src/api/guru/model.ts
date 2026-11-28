/**
 * GURU inference in plain TypeScript, so it runs inside the website's own serverless function:
 * no Python, no GPU, no external API. Mirrors guru/guru/model.py exactly (pre-LayerNorm
 * encoder-decoder, tied output embedding, greedy decoding with a KV cache).
 * guru/guru/export.py writes the weight file it loads.
 */
export type GuruHeader = {
  config: { vocab: number; d_model: number; heads: number; ff: number; enc_layers: number; dec_layers: number; max_len: number };
  step: number | null;
  tensors: { name: string; shape: number[]; offset: number; length: number }[];
  defects: Record<string, { noun: string; plural: string; variants: string[] }>;
  dirt: string[];
};

const PAD = 0, BOS = 1, EOS = 2, UNK = 3, FIRST = 32;

const NORMALISE: Record<string, string> = {
  "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", " ": " ", "\n": " ", "\t": " ",
};
export const normalise = (s: string) => s.replace(/[‘’“”–— \n\t]/g, (c) => NORMALISE[c]);

export function encode(text: string): number[] {
  return Array.from(normalise(text), (ch) => {
    let c = ch.codePointAt(0)!;
    if (c > 255) c = 63; // "?" like Python's latin-1 "replace"
    return c >= FIRST && c < 127 ? 4 + c - FIRST : UNK;
  });
}

export function decode(ids: number[]): string {
  let out = "";
  for (const i of ids) {
    if (i === EOS) break;
    if (i >= 4) out += String.fromCharCode(FIRST + i - 4);
  }
  return out;
}

type Linear = { w: Float32Array; b: Float32Array; nin: number; nout: number };
type Norm = { w: Float32Array; b: Float32Array };
type Attn = { q: Linear; k: Linear; v: Linear; o: Linear };
type Block = { norms: Norm[]; self: Attn; cross?: Attn; a: Linear; b: Linear };

/** out = W x + b, reading x at `xo` and writing out at `oo`. */
function linear(l: Linear, x: Float32Array, xo: number, out: Float32Array, oo: number) {
  const { w, b, nin, nout } = l;
  const n4 = nin - (nin % 4);
  for (let r = 0; r < nout; r++) {
    const row = r * nin;
    let a = 0, c = 0, d = 0, e = 0;
    for (let i = 0; i < n4; i += 4) {
      a += w[row + i] * x[xo + i];
      c += w[row + i + 1] * x[xo + i + 1];
      d += w[row + i + 2] * x[xo + i + 2];
      e += w[row + i + 3] * x[xo + i + 3];
    }
    for (let i = n4; i < nin; i++) a += w[row + i] * x[xo + i];
    out[oo + r] = a + c + d + e + b[r];
  }
}

function layerNorm(n: Norm, x: Float32Array, xo: number, out: Float32Array, oo: number, d: number) {
  let mean = 0;
  for (let i = 0; i < d; i++) mean += x[xo + i];
  mean /= d;
  let v = 0;
  for (let i = 0; i < d; i++) v += (x[xo + i] - mean) ** 2;
  const inv = 1 / Math.sqrt(v / d + 1e-5);
  for (let i = 0; i < d; i++) out[oo + i] = (x[xo + i] - mean) * inv * n.w[i] + n.b[i];
}

/** Exact GELU through erfc (Chebyshev fit, relative error below 1.2e-7). */
function gelu(x: number) {
  const z = Math.abs(x) * Math.SQRT1_2;
  const t = 1 / (1 + 0.5 * z);
  const erfc = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 +
    t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? x * (1 - 0.5 * erfc) : x * 0.5 * erfc;
}

export class GuruModel {
  readonly header: GuruHeader;
  private d: number;
  private h: number;
  private emb: Float32Array;
  private posE: Float32Array;
  private posD: Float32Array;
  private enc: Block[];
  private dec: Block[];
  private ne: Norm;
  private nd: Norm;

  constructor(bytes: Uint8Array) {
    const hlen = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
    this.header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + hlen))) as GuruHeader;
    const data = new Float32Array(bytes.slice(4 + hlen).buffer); // copy: guarantees 4-byte alignment
    const map = new Map(this.header.tensors.map((t) => [t.name, t]));
    const get = (name: string) => {
      const t = map.get(name);
      if (!t) throw new Error(`GURU model file is missing ${name}`);
      return data.subarray(t.offset, t.offset + t.length);
    };
    const lin = (name: string): Linear => {
      const [nout, nin] = map.get(`${name}.weight`)!.shape;
      return { w: get(`${name}.weight`), b: get(`${name}.bias`), nin, nout };
    };
    const norm = (name: string): Norm => ({ w: get(`${name}.weight`), b: get(`${name}.bias`) });
    const attn = (p: string): Attn => ({ q: lin(`${p}.q`), k: lin(`${p}.k`), v: lin(`${p}.v`), o: lin(`${p}.o`) });
    const c = this.header.config;
    this.d = c.d_model;
    this.h = c.heads;
    this.emb = get("emb.weight");
    this.posE = get("pos_e.weight");
    this.posD = get("pos_d.weight");
    this.enc = Array.from({ length: c.enc_layers }, (_, i) => ({
      norms: [norm(`enc.${i}.n1`), norm(`enc.${i}.n2`)], self: attn(`enc.${i}.attn`),
      a: lin(`enc.${i}.ffn.a`), b: lin(`enc.${i}.ffn.b`),
    }));
    this.dec = Array.from({ length: c.dec_layers }, (_, i) => ({
      norms: [norm(`dec.${i}.n1`), norm(`dec.${i}.n2`), norm(`dec.${i}.n3`)], self: attn(`dec.${i}.self_attn`),
      cross: attn(`dec.${i}.cross`), a: lin(`dec.${i}.ffn.a`), b: lin(`dec.${i}.ffn.b`),
    }));
    this.ne = norm("ne");
    this.nd = norm("nd");
  }

  /** Multi-head attention of one query row over `n` cached keys and values; writes the projected result. */
  private attend(a: Attn, q: Float32Array, k: Float32Array, v: Float32Array, n: number, out: Float32Array) {
    const { d, h } = this;
    const dh = d / h;
    const scale = 1 / Math.sqrt(dh);
    const joined = new Float32Array(d);
    const s = new Float32Array(n);
    for (let head = 0; head < h; head++) {
      const off = head * dh;
      let max = -Infinity;
      for (let j = 0; j < n; j++) {
        let dot = 0;
        const kj = j * d + off;
        for (let i = 0; i < dh; i++) dot += q[off + i] * k[kj + i];
        s[j] = dot * scale;
        if (s[j] > max) max = s[j];
      }
      let sum = 0;
      for (let j = 0; j < n; j++) sum += s[j] = Math.exp(s[j] - max);
      for (let j = 0; j < n; j++) {
        const w = s[j] / sum;
        const vj = j * d + off;
        for (let i = 0; i < dh; i++) joined[off + i] += w * v[vj + i];
      }
    }
    linear(a.o, joined, 0, out, 0);
  }

  private ffnResidual(block: Block, norm: Norm, x: Float32Array, xo: number) {
    const d = this.d;
    const n = new Float32Array(d), mid = new Float32Array(block.a.nout), out = new Float32Array(d);
    layerNorm(norm, x, xo, n, 0, d);
    linear(block.a, n, 0, mid, 0);
    for (let i = 0; i < mid.length; i++) mid[i] = gelu(mid[i]);
    linear(block.b, mid, 0, out, 0);
    for (let i = 0; i < d; i++) x[xo + i] += out[i];
  }

  private embed(id: number, pos: Float32Array, t: number, x: Float32Array, xo: number) {
    const d = this.d, scale = Math.sqrt(d);
    for (let i = 0; i < d; i++) x[xo + i] = this.emb[id * d + i] * scale + pos[t * d + i];
  }

  private encodeSource(ids: number[]): Float32Array {
    const d = this.d, T = ids.length;
    const x = new Float32Array(T * d);
    ids.forEach((id, t) => this.embed(id, this.posE, t, x, t * d));
    const n = new Float32Array(T * d), q = new Float32Array(d), k = new Float32Array(T * d), v = new Float32Array(T * d), out = new Float32Array(d);
    for (const l of this.enc) {
      for (let t = 0; t < T; t++) {
        layerNorm(l.norms[0], x, t * d, n, t * d, d);
        linear(l.self.k, n, t * d, k, t * d);
        linear(l.self.v, n, t * d, v, t * d);
      }
      for (let t = 0; t < T; t++) {
        linear(l.self.q, n, t * d, q, 0);
        this.attend(l.self, q, k, v, T, out);
        for (let i = 0; i < d; i++) x[t * d + i] += out[i];
      }
      for (let t = 0; t < T; t++) this.ffnResidual(l, l.norms[1], x, t * d);
    }
    for (let t = 0; t < T; t++) layerNorm(this.ne, x, t * d, x, t * d, d);
    return x;
  }

  /** Greedy decoding of one source string. */
  generate(source: string, maxNew = 340): string {
    const { d } = this;
    const c = this.header.config;
    const ids = encode(source).slice(0, c.max_len);
    if (!ids.length) return "";
    const T = ids.length;
    const mem = this.encodeSource(ids);
    const steps = Math.min(maxNew, c.max_len - 1);
    const caches = this.dec.map((l) => {
      const ck = new Float32Array(T * d), cv = new Float32Array(T * d);
      for (let t = 0; t < T; t++) {
        linear(l.cross!.k, mem, t * d, ck, t * d);
        linear(l.cross!.v, mem, t * d, cv, t * d);
      }
      return { ck, cv, sk: new Float32Array(steps * d), sv: new Float32Array(steps * d) };
    });
    const x = new Float32Array(d), n = new Float32Array(d), q = new Float32Array(d), out = new Float32Array(d);
    const result: number[] = [];
    let token = BOS;
    for (let t = 0; t < steps; t++) {
      this.embed(token, this.posD, t, x, 0);
      this.dec.forEach((l, i) => {
        const cache = caches[i];
        layerNorm(l.norms[0], x, 0, n, 0, d);
        linear(l.self.q, n, 0, q, 0);
        linear(l.self.k, n, 0, cache.sk, t * d);
        linear(l.self.v, n, 0, cache.sv, t * d);
        this.attend(l.self, q, cache.sk, cache.sv, t + 1, out);
        for (let j = 0; j < d; j++) x[j] += out[j];
        layerNorm(l.norms[1], x, 0, n, 0, d);
        linear(l.cross!.q, n, 0, q, 0);
        this.attend(l.cross!, q, cache.ck, cache.cv, T, out);
        for (let j = 0; j < d; j++) x[j] += out[j];
        this.ffnResidual(l, l.norms[2], x, 0);
      });
      layerNorm(this.nd, x, 0, n, 0, d);
      let best = PAD, bestScore = -Infinity;
      for (let v = 0; v < c.vocab; v++) {
        let s = 0;
        for (let j = 0; j < d; j++) s += this.emb[v * d + j] * n[j];
        if (s > bestScore) { bestScore = s; best = v; }
      }
      if (best === EOS) break;
      result.push(best);
      token = best;
    }
    return decode(result);
  }
}
