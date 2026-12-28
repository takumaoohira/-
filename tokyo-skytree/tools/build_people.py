#!/usr/bin/env python3
"""通行人12人分の人体・衣服・髪を組み立てる（素材は MakeHuman の CC0 配布物）。

使い方: python3 build_people.py <素材フォルダ> <中間出力フォルダ>
  素材フォルダには base.obj / default.mhskel / default_weights.mhw と、
  a/（makehuman_system_assets_cc0.zip の clothes, hair, skins, eyes, eyebrows）、t/（macrodetails の *.target）を置く。
  続けて pack_people.mjs で間引きと圧縮を行い data/people/ に書き出す。
"""
import json, os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)


def read_obj(path):
    v, vt, faces = [], [], []
    g = ''
    for ln in open(path, encoding='utf8', errors='replace'):
        p = ln.split()
        if not p:
            continue
        if p[0] == 'v':
            v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt':
            vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g':
            g = p[1] if len(p) > 1 else ''
        elif p[0] == 'f':
            q = [tuple(int(x) if x else 0 for x in (c.split('/') + ['0'])[:2]) for c in p[1:]]
            for k in range(1, len(q) - 1):
                faces.append((g, q[0], q[k], q[k + 1]))
    return np.array(v), np.array(vt), faces


BASE_V, BASE_T, BASE_F = read_obj(f'{SRC}/base.obj')
SK = json.load(open(f'{SRC}/default.mhskel'))
WG = json.load(open(f'{SRC}/default_weights.mhw'))['weights']
BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'uarmL', 'uarmR', 'larmL', 'larmR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR']


def bone_of(n):
    s = 1 if n.endswith('.R') else 0
    if re.match(r'root|pelvis|spine05|spine04', n): return 0
    if re.match(r'spine0[32]', n): return 1
    if re.match(r'spine01|clavicle|shoulder|breast', n): return 2
    if n.startswith('neck'): return 3
    if n.startswith('upperarm'): return 5 + s
    if re.match(r'lowerarm|wrist|finger|metacarpal', n): return 7 + s
    if n.startswith('upperleg'): return 9 + s
    if n.startswith('lowerleg'): return 11 + s
    if re.match(r'foot|toe', n): return 13 + s
    return 4


W = np.zeros((len(BASE_V), 15))
for b, l in WG.items():
    k = bone_of(b)
    for i, w in l:
        W[int(i), k] += w
W /= np.maximum(W.sum(1, keepdims=True), 1e-6)


def target(name):
    d = np.zeros_like(BASE_V)
    for ln in open(f'{SRC}/t/{name}.target'):
        if ln[0] == '#': continue
        p = ln.split()
        if len(p) == 4: d[int(p[0])] = [float(x) for x in p[1:]]
    return d


def mhclo(kind, name):
    d = f'{SRC}/a/{kind}/{name}'
    fn = [f for f in os.listdir(d) if f.endswith('.mhclo')][0]
    scale, rows, dele, mode, obj, mat = {}, [], set(), None, None, None
    for ln in open(f'{d}/{fn}', encoding='utf8'):
        p = ln.split()
        if not p or p[0] == '#': continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): scale['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3]))
        elif p[0] == 'obj_file': obj = p[1]
        elif p[0] == 'material': mat = p[1]
        elif p[0] == 'verts': mode = 'v'
        elif p[0] == 'delete_verts': mode = 'd'
        elif mode == 'v' and re.match(r'^\d+$', p[0]) and len(p) in (1, 6, 9): rows.append([float(x) for x in p])
        elif mode == 'd':
            t = ln.replace('-', ' - ').split(); i = 0
            while i < len(t):
                if i + 2 < len(t) and t[i + 1] == '-':
                    dele.update(range(int(t[i]), int(t[i + 2]) + 1)); i += 3
                else:
                    dele.add(int(t[i])); i += 1
    _, vt, f = read_obj(f'{d}/{obj}')
    tex = None
    for ln in open(f'{d}/{mat}', encoding='utf8'):
        p = ln.split()
        if p and p[0] == 'diffuseTexture': tex = f'{d}/{p[1]}'
    idx = np.array([[int(r[0])] * 3 if len(r) == 1 else [int(x) for x in r[:3]] for r in rows])
    wt = np.array([[1, 0, 0] if len(r) == 1 else r[3:6] for r in rows])
    off = np.array([[0, 0, 0] if len(r) < 9 else r[6:9] for r in rows])
    return dict(idx=idx, wt=wt, off=off, scale=scale, vt=vt, f=f, dele=dele, tex=tex)


def fit(c, V):
    s = np.ones(3)
    for a, (i, j, den) in c['scale'].items(): s[a] = abs(V[i, a] - V[j, a]) / den
    P = (V[c['idx']] * c['wt'][..., None]).sum(1) + c['off'] * s
    w = (W[c['idx']] * np.abs(c['wt'])[..., None]).sum(1)
    return P, w / np.maximum(w.sum(1, keepdims=True), 1e-6)


# 組み合わせ：性別, 体形（対象, 重み）, 肌, 服, 髪, 靴, 身長m, 髪の濃さ
P = [
    ('m', [('asian-male-young', 1)], 'young_asian_male', 'male_casualsuit05', 'short02', 'shoes05', 1.73, .55),
    ('m', [('asian-male-young', 1), ('u-male-young-minweight', .35)], 'young_asian_male', 'male_casualsuit03', 'short04', 'shoes01', 1.70, .8),
    ('m', [('asian-male-young', .5), ('asian-male-old', .5)], 'middleage_asian_male', 'male_elegantsuit01', 'short01', 'shoes04', 1.72, .8),
    ('m', [('asian-male-young', .2), ('asian-male-old', .8), ('u-male-old-maxweight', .25)], 'old_asian_male', 'male_casualsuit01', 'short04', 'shoes02', 1.66, 1.9),
    ('m', [('caucasian-male-young', 1)], 'middleage_caucasian_male', 'male_casualsuit06', 'short02', 'shoes06', 1.80, .9),
    ('m', [('asian-male-young', 1), ('u-male-young-maxweight', .3)], 'young_asian_male', 'male_casualsuit02', 'short01', 'shoes05', 1.75, .7),
    ('f', [('asian-female-young', 1)], 'young_asian_female', 'female_casualsuit01', 'ponytail01', 'shoes05', 1.59, .5),
    ('f', [('asian-female-young', 1), ('u-female-young-minweight', .3)], 'young_asian_female', 'female_elegantsuit01', 'bob01', 'shoes03', 1.61, .8),
    ('f', [('asian-female-young', .45), ('asian-female-old', .55)], 'middleage_asian_female', 'male_casualsuit05', 'bob01', 'shoes06', 1.57, .7),
    ('f', [('asian-female-young', 1)], 'young_asian_female', 'male_casualsuit02', 'long01', 'shoes01', 1.60, .45),
    ('f', [('asian-female-young', .15), ('asian-female-old', .85), ('u-female-old-maxweight', .2)], 'old_asian_female', 'male_casualsuit03', 'short03', 'shoes04', 1.53, 1.2),
    ('f', [('caucasian-female-young', 1)], 'middleage_caucasian_female', 'female_elegantsuit01', 'ponytail01', 'shoes03', 1.68, 1.1),
]
AW, AH = 2048, 1024
RG = dict(head=(0, 0, 448, 1024), hair=(448, 0, 576, 512), body=(448, 512, 384, 384), shoe=(832, 512, 192, 192), eye=(832, 704, 128, 128), brow=(448, 896, 256, 128), suit=(1024, 0, 1024, 1024))
PART = dict(head=0, body=0, eye=0, brow=0, suit=1, hair=2, shoe=3)


def jpos(V, name): return V[SK['joints'][name]].mean(0)


def scrub(im, name):
    """制作元のロゴが入ったシャツは、ロゴと縁取りの橙色をまわりの布の色で埋める"""
    if name not in ('male_casualsuit02', 'male_casualsuit04', 'female_casualsuit01', 'male_casualsuit06'): return im
    a = np.asarray(im.convert('RGB')).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if name == 'male_casualsuit06':
        d = np.abs(a - np.stack([box(a[..., c], 40) for c in range(3)], -1)).max(-1)
        m = (d > 1.2) & (np.arange(a.shape[0])[:, None] < a.shape[0] * .42)
    else: m = ((r > b + 5) & (r > 90)) | ((abs(r - b) < 45) & (abs(r - g) < 40) & (r > 130) & (np.arange(a.shape[0])[:, None] < a.shape[0]))
    if name != 'male_casualsuit06':  # 青いシャツの領域の中だけ
        shirt = ((b > r + 45) & (b > g + 20)).astype(np.uint8) * 255
        near = np.asarray(Image.fromarray(shirt).resize((256, 256)).filter(ImageFilter.GaussianBlur(9)).resize(im.size)) > 120
        m &= near
        if name == 'female_casualsuit01': m |= (r > b + 30) & (r > 110)
    M = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0
    k = (~M).astype(float); acc = a * k[..., None]
    fill = np.stack([box(acc[..., c], 45) for c in range(3)], -1) / np.maximum(box(k, 45), 1e-3)[..., None]
    a[M] = fill[M]
    return Image.fromarray(a.clip(0, 255).astype(np.uint8)).convert('RGBA')


def box(x, s):
    for ax in (0, 1):
        c = np.cumsum(np.pad(x, [(s + 1, s) if i == ax else (0, 0) for i in (0, 1)], mode='edge'), ax)
        n = x.shape[ax]; x = (np.take(c, np.arange(2 * s + 1, 2 * s + 1 + n), ax) - np.take(c, np.arange(n), ax)) / (2 * s + 1)
    return x


par = list(range(len(BASE_T)))


def find(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a


for f in BASE_F:
    if f[0] == 'body':
        r = find(f[1][1] - 1)
        for v in f[2:]: par[find(v[1] - 1)] = r
FACE = find(next(v[1] - 1 for f in BASE_F if f[0] == 'body' for v in f[1:] if BASE_T[v[1] - 1, 0] > .97))
ISL = [i for i in range(len(BASE_T)) if find(i) == FACE]
ONLY = [int(x) for x in sys.argv[3:]]   # 番号を渡すとその人だけ作る（並列実行用）
for n, (sex, tg, skin, suit, hair, shoe, H, hk) in enumerate(P):
    if ONLY and n not in ONLY: continue
    V = BASE_V + sum(target(t) * w for t, w in tg)
    parts, dele = [], set()
    atlas = Image.new('RGBA', (AW, AH), (128, 128, 128, 255))
    for reg, kind, nm in (('suit', 'clothes', suit), ('shoe', 'clothes', shoe), ('hair', 'hair', hair), ('brow', 'eyebrows', 'eyebrow001' if sex == 'm' else 'eyebrow002')):
        c = mhclo(kind, nm); dele |= c['dele']; pos, w = fit(c, V)
        im = scrub(Image.open(c['tex']).convert('RGBA'), nm)
        if reg == 'hair':
            a = np.asarray(im).astype(float); l = a[..., :3].mean(-1, keepdims=True); a[..., :3] = (l * .65 + a[..., :3] * .35) * hk; im = Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA')
        parts.append((reg, pos, w, c['vt'], [f[1:] for f in c['f']], im))
    bf = [f for f in BASE_F if f[0] == 'body' and not any(v[0] - 1 in dele for v in f[1:])]
    # 肌の画像の配置から、顔（右側の大きな島）・口の中と眼窩（使わない）・それ以外に分ける
    uvr = lambda f, a, b: all(a[0] <= BASE_T[v[1] - 1, 0] <= b[0] and a[1] <= BASE_T[v[1] - 1, 1] <= b[1] for v in f[1:])
    bf = [f for f in bf if not (uvr(f, (.755, 0), (.93, .14)) or uvr(f, (.01, .545), (.153, .635)))]
    hset = set(ISL)
    isH = lambda f: f[1][1] - 1 in hset
    sk = Image.open([f'{SRC}/a/skins/{skin}/{f}' for f in os.listdir(f'{SRC}/a/skins/{skin}') if f.endswith('.png') and 'diffuse' in f][0]).convert('RGBA')
    hf = [f[1:] for f in bf if isH(f)]; uvh = BASE_T[[v[1] - 1 for f in hf for v in f]]
    u0, u1 = uvh.min(0) - .004, uvh.max(0) + .004
    crop = sk.crop((int(u0[0] * sk.width), int((1 - u1[1]) * sk.height), int(u1[0] * sk.width), int((1 - u0[1]) * sk.height)))
    parts.append(('head', V, W, (BASE_T - u0) / (u1 - u0), hf, crop))
    ob = [f[1:] for f in bf if not isH(f)]
    m = Image.new('L', (512, 512), 0); d = ImageDraw.Draw(m)   # 見える部分（腕・手・脚）だけ残し、残りは肌色の無地にする
    for f in ob: d.polygon([(BASE_T[v[1] - 1, 0] * 512, (1 - BASE_T[v[1] - 1, 1]) * 512) for v in f], fill=255)
    m = m.filter(ImageFilter.MaxFilter(7)); sb = sk.resize((512, 512), Image.LANCZOS); a = np.asarray(sb.convert('RGB')); mk = np.asarray(m) > 0
    flat = Image.new('RGBA', (512, 512), tuple(int(x) for x in a[mk].mean(0)) + (255,)); flat.paste(sb, (0, 0), m)
    parts.append(('body', V, W, BASE_T, ob, flat))
    e = mhclo('eyes', 'low-poly')
    if True:
        pos, w = fit(e, V); w[:] = 0; w[:, 4] = 1
        parts.append(('eye', pos, w, e['vt'], [f[1:] for f in e['f']], Image.open(f'{SRC}/a/eyes/materials/brown_eye.png').convert('RGBA')))
    # 1つの頂点列へ
    OP, ON, OU, OW, OI, OK, seen = [], [], [], [], {}, [], {}
    lo, hi = min(p[1][[v[0] - 1 for f in p[4] for v in f], 1].min() for p in parts), V[[v[0] - 1 for f in hf for v in f], 1].max()
    S = H / (hi - lo)
    for pi, (reg, pos, w, vt, fs, im) in enumerate(parts):
        x, y, rw, rh = RG[reg]; t = im.resize((rw, rh), Image.LANCZOS)
        if reg not in ('hair', 'brow'): t.putalpha(255)
        atlas.paste(t, (x, y))
        nn = np.zeros_like(pos); fi = np.array([[v[0] - 1 for v in f] for f in fs]); fn = np.cross(pos[fi[:, 1]] - pos[fi[:, 0]], pos[fi[:, 2]] - pos[fi[:, 0]])
        for k in range(3): np.add.at(nn, fi[:, k], fn)
        nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
        low = set()   # 服は、つながった布ごとに上（1）と下（4）を分ける
        if reg == 'suit':
            pr = list(range(len(pos)))
            def fd(a):
                while pr[a] != a: pr[a] = pr[pr[a]]; a = pr[a]
                return a
            for f in fs:
                for v in f[1:]: pr[fd(v[0] - 1)] = fd(f[0][0] - 1)
            mn = {}
            for i in range(len(pos)): r = fd(i); mn[r] = min(mn.get(r, 9e9), (pos[i, 1] - lo) * S)
            low = {i for i in range(len(pos)) if mn[fd(i)] < .42 * H}
            if len(low) == len(pos): low = {i for i in low if (pos[i, 1] - lo) * S < .56 * H}   # 上下が一続きの服は腰の高さで分ける
        if suit == 'female_elegantsuit01' and reg == 'suit':   # スカートは左右の脚へなだらかに追従させ、裂けないようにする
            for i in low:
                hp = min(1, max(.25, (pos[i, 1] - lo) * S / H * 5 - 1.5)); t = np.clip(pos[i, 0] * S / .22 + .5, 0, 1); w[i] = 0; w[i, 0] = hp; w[i, 9] = (1 - hp) * t; w[i, 10] = (1 - hp) * (1 - t)
        I = []
        for f in fs:
            for vi, ti in f:
                key = (pi, vi, ti)
                if key not in seen:
                    seen[key] = len(OP); q = pos[vi - 1]; OP.append([q[0] * S, (q[1] - lo) * S, q[2] * S]); ON.append(nn[vi - 1])
                    uv = np.clip(vt[ti - 1], 0.002, .998); OU.append([(x + uv[0] * rw) / AW, (y + (1 - uv[1]) * rh) / AH])
                    b = np.argsort(-w[vi - 1])[:4]; bw = w[vi - 1][b]; OW.append([*b, *(bw / bw.sum())]); OK.append(4 if vi - 1 in low else PART[reg])
                I.append(seen[key])
        if reg in ('hair', 'brow') and reg == 'hair':  # 髪は裏からも見える
            I += [I[i + d] for i in range(0, len(I), 3) for d in (0, 2, 1)]
        OI.setdefault(reg, []).extend(I)
    J = lambda b, e='head': [float((jpos(V, SK['bones'][b][e]) * S)[0]), float((jpos(V, SK['bones'][b][e])[1] - lo) * S), float((jpos(V, SK['bones'][b][e]) * S)[2])]
    joints = [J('root'), J('spine03'), J('spine01'), J('neck01'), J('head')] + [J(f'{b}.{s}') for b in ('upperarm01', 'lowerarm01', 'upperleg01', 'lowerleg01', 'foot') for s in 'LR']
    atlas.save(f'{OUT}/p{n}.png')
    json.dump(dict(p=np.array(OP).round(5).ravel().tolist(), n=np.array(ON).round(4).ravel().tolist(), u=np.array(OU).round(6).ravel().tolist(), w=np.array(OW).round(4).ravel().tolist(), k=OK, i=OI, j=joints, wrist=[J('wrist.L'), J('wrist.R')], sex=sex, h=H), open(f'{OUT}/p{n}.json', 'w'))
    print(n, sex, suit, len(OP), {k: len(v) // 3 for k, v in OI.items()}, 'S', round(S, 4))
