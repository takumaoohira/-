#!/usr/bin/env node
// build_people.py の中間出力を、近距離・遠距離の2段階に間引いて data/people/ にまとめる。
// 使い方: node pack_people.mjs <中間フォルダ> <出力フォルダ>（meshoptimizer と sharp が必要）
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const [, , IN, OUT] = process.argv;
const req = createRequire(process.env.MODDIR ? path.resolve(process.env.MODDIR) + '/x.js' : import.meta.url);
const { MeshoptSimplifier: S } = await import(req.resolve('meshoptimizer').replace(/\.cjs$/, '.js'));
const sharp = req('sharp');
await S.ready;
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
// 部位ごとの三角形の上限 [近距離, 遠距離]
const LIM = { suit: [3400, 420], shoe: [500, 40], hair: [2600, 260], brow: [192, 0], head: [2600, 160], body: [1500, 90], eye: [172, 0] };
const people = [];
for (let n = 0; fs.existsSync(`${IN}/p${n}.json`); n++) {
  const d = JSON.parse(fs.readFileSync(`${IN}/p${n}.json`)), P = new Float32Array(d.p), nv = P.length / 3, lods = [];
  for (const L of [0, 1]) {
    const idx = [];
    for (const [k, I] of Object.entries(d.i)) {
      let src = new Uint32Array(I); const lim = LIM[k][L]; if (!lim) continue;
      const half = k === 'hair'; if (half) src = src.slice(0, src.length / 2);
      const t = Math.min(src.length, (half ? lim / 2 : lim) * 3 | 0);
      let r = src.length > t ? S.simplify(src, P, 3, t, L ? 0.2 : 0.03, [])[0] : src;
      if (L && r.length > t * 1.6 && S.simplifySloppy) r = S.simplifySloppy(src, P, 3, null, t, 0.2)[0] ?? r;
      idx.push(...r); if (half) for (let i = 0; i < r.length; i += 3) idx.push(r[i], r[i + 2], r[i + 1]);
    }
    const map = new Int32Array(nv).fill(-1), keep = []; for (const i of idx) if (map[i] < 0) { map[i] = keep.length; keep.push(i); }
    const m = keep.length, p = new Int16Array(m * 3), nn = new Int8Array(m * 3), u = new Uint16Array(m * 2), bi = new Uint8Array(m * 4), bw = new Uint8Array(m * 4), k = new Uint8Array(m);
    keep.forEach((s, i) => { for (let a = 0; a < 3; a++) { p[i * 3 + a] = Math.round(d.p[s * 3 + a] / 2 * 32767); nn[i * 3 + a] = Math.round(d.n[s * 3 + a] * 127); } u[i * 2] = d.u[s * 2] * 65535; u[i * 2 + 1] = d.u[s * 2 + 1] * 65535; for (let a = 0; a < 4; a++) { bi[i * 4 + a] = d.w[s * 8 + a]; bw[i * 4 + a] = Math.round(d.w[s * 8 + 4 + a] * 255); } k[i] = d.k[s]; });
    lods.push({ n: m, t: idx.length / 3, p: b64(p), nn: b64(nn), u: b64(u), bi: b64(bi), bw: b64(bw), k: b64(k), i: b64(new Uint16Array(idx.map(i => map[i]))) });
  }
  people.push({ sex: d.sex, h: d.h, j: d.j.map(q => q.map(x => +x.toFixed(4))), wrist: d.wrist, lods });
  await sharp(`${IN}/p${n}.png`).webp({ quality: 80, alphaQuality: 80, effort: 5 }).toFile(`${OUT}/p${n}.webp`);
  console.log(n, lods.map(l => l.n + 'v/' + l.t + 't').join(' '), (fs.statSync(`${OUT}/p${n}.webp`).size / 1024 | 0) + 'KB');
}
fs.writeFileSync(`${OUT}/people.json`, JSON.stringify({ credit: 'MakeHuman (CC0 1.0) を加工', people }));
console.log((fs.statSync(`${OUT}/people.json`).size / 1e6).toFixed(2) + 'MB');
