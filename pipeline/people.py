"""Turns MakeHuman's free bodies, clothes and hair into the small files the game draws people from.

    python3 pipeline/people.py <makehuman data folder>

The folder is /usr/share/makehuman/data from the Debian and Ubuntu package `makehuman-data`. It isn't committed.
Needs numpy, scipy, pillow and fast-simplification. Writes public/people/people.json and the pictures beside it.
"""
import base64
import json
import sys
from pathlib import Path

import fast_simplification
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

DATA = Path(sys.argv[1])
OUT = Path(__file__).parent.parent / 'public' / 'people'
SIZE = 2048

# --- MakeHuman's files -------------------------------------------------------------------------------------------------

BASE = np.load(DATA / '3dobjs/base.npz')
TARGETS = np.load(DATA / 'targets.npz')
N = len(BASE['coord'])


def groups(npz):
    text, at = npz['fgstr'].tobytes().decode(), list(npz['fgidx']) + [len(npz['fgstr'])]
    return [text[a:b].strip('\0') for a, b in zip(at, at[1:])]


GROUPS = groups(BASE)
JOINT = {n[6:]: np.unique(BASE['fvert'][BASE['group'] == g]) for g, n in enumerate(GROUPS) if n.startswith('joint-')}


def bone_weights():
    """How much each corner of the base follows each limb: columns are body, left arm, left forearm, right arm, right forearm, left thigh, shin, foot, right thigh, shin, foot, head, left collarbone, right collarbone."""
    w = np.zeros((N, 14))
    for bone, pairs in json.loads((DATA / 'rigs/default_weights.mhw').read_text())['weights'].items():
        side = 0 if bone.endswith('.L') else 1
        name = bone.split('.')[0]
        col = 0
        if name.startswith('upperarm'): col = 1 + 2 * side
        elif name.startswith(('lowerarm', 'wrist', 'finger', 'metacarpal')): col = 2 + 2 * side
        elif name.startswith('upperleg'): col = 5 + 3 * side
        elif name.startswith('lowerleg'): col = 6 + 3 * side
        elif name.startswith(('foot', 'toe')): col = 7 + 3 * side
        elif name.startswith(('clavicle', 'shoulder')): col = 12 + side
        elif not name.startswith(('spine', 'root', 'pelvis', 'breast')): col = 11
        for v, k in pairs: w[int(v), col] += k
    # Bones that only move the body leave no weight behind.
    w[w.sum(1) == 0, 0] = 1
    return w / w.sum(1, keepdims=True)


WEIGHTS = bone_weights()


def target(name):
    d = np.zeros((N, 3))
    d[TARGETS[f'targets/macrodetails/{name}.index']] = TARGETS[f'targets/macrodetails/{name}.vector'] * 1e-3
    return d


class Mesh:
    def __init__(self, pos, uv, tris, uvs, weights):
        self.pos, self.uv, self.tris, self.uvs, self.weights = pos, uv, tris, uvs, weights

    def only(self, keep): return Mesh(self.pos, self.uv, self.tris[keep], self.uvs[keep], self.weights)


def quads(npz):
    """Triangles, and the picture corners that go with them. A triangle is stored as a quad with a corner repeated."""
    f, t, out, tex = npz['fvert'], npz['fuvs'], [], []
    for a, b in ((1, 2), (2, 3)):
        ok = (f[:, 0] != f[:, a]) & (f[:, 0] != f[:, b]) & (f[:, a] != f[:, b])
        out.append(np.stack([f[ok, 0], f[ok, a], f[ok, b]], 1)); tex.append(np.stack([t[ok, 0], t[ok, a], t[ok, b]], 1))
    return np.concatenate(out).astype(int), np.concatenate(tex).astype(int)


def fitted(folder, body, name=None, kind='mhclo'):
    """A garment, haircut or light body, stretched over this body."""
    d = DATA / folder
    name = name or d.name
    npz, scale, rows, reading = np.load(d / f'{name}.npz'), np.ones(3), [], False
    for line in (d / f'{name}.{kind}').read_text().splitlines():
        p = line.split()
        if not p: continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'):
            k = 'xyz'.index(p[0][0]); scale[k] = abs(body[int(p[1]), k] - body[int(p[2]), k]) / float(p[3])
        elif p[0] == 'verts': reading = True
        elif reading and p[0].lstrip('-').isdigit(): rows.append([float(x) for x in p] if len(p) > 1 else [int(p[0])] * 3 + [1, 0, 0, 0, 0, 0])
        elif p[0] == 'delete_verts': reading = False
    rows = np.array(rows)
    on, k, off = rows[:, :3].astype(int), rows[:, 3:6], rows[:, 6:9] if rows.shape[1] > 6 else 0
    pos = (body[on] * k[:, :, None]).sum(1) + off * scale
    w = (WEIGHTS[on] * np.abs(k)[:, :, None]).sum(1)
    tris, uvs = quads(npz)
    return Mesh(pos, npz['texco'].astype(float), tris, uvs, w / w.sum(1, keepdims=True))


# --- Bodies ------------------------------------------------------------------------------------------------------------

def morph(sex, african, asian, old=0.0, build='averagemuscle-averageweight', face=None):
    """`african` and `asian` say how much of each, and the rest is European. `face` swaps the head for another mix on the same body."""
    white = 1 - african - asian
    d = np.zeros((N, 3))
    for age, much in (('young', 1 - old), ('old', old)):
        if not much: continue
        d += much * target(f'universal-{sex}-{age}-{build}')
        for race, k in (('african', african), ('asian', asian), ('caucasian', white)):
            if k: d += much * k * target(f'{race}-{sex}-{age}')
    return BASE['coord'] + d


# A few of the many faces of Cape Town.
FACES = {'A': dict(african=0.95, asian=0.0), 'B': dict(african=0.4, asian=0.3), 'C': dict(african=0.8, asian=0.05, old=0.75), 'D': dict(african=0.1, asian=0.15)}


def smile(sex):
    """At rest, but not cross."""
    d = np.zeros((N, 3))
    for name, much in (('mouth-corner-puller', 0.3), ('eyebrows-left-inner-up', 0.25), ('eyebrows-right-inner-up', 0.25)):
        f = f'targets/expression/units/african/{name}'
        d[TARGETS[f + '.index']] += much * TARGETS[f + '.vector'] * 1e-3
    return d


def turn(a, b):
    """The smallest turn that takes direction a to direction b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def about(a):
    return np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])


# Where the walk in src/city/gait.ts bends people, in metres.
HIP, KNEE, ANKLE, SHOULDER, ELBOW, TALL, DROOP, TWIST = 0.92, 0.49, 0.1, 1.42, 1.11, 1.76, 14, -0.9


class Pose:
    """Lowers the arms, straightens the legs and lines the joints up with the walk. Works for anything fitted to the same body."""

    def __init__(self, body):
        j = {k: body[v].mean(0) for k, v in JOINT.items()}
        self.moves = [(np.eye(3), np.zeros(3), np.zeros(3))] * 14
        for side, s, arm, leg in (('l', 1, 1, 5), ('r', -1, 3, 8)):
            sh, el, ha, hip, kn, an = (j[f'{side}-{n}'] for n in ('shoulder', 'elbow', 'hand', 'upper-leg', 'knee', 'ankle'))
            up, low = turn(el - sh, np.array([0.085 * s, -1, 0.0])), about(TWIST * s) @ turn(ha - el, np.array([0.03 * s, -1, 0.0]))
            # Hanging arms pull the shoulders down and in a little.
            inner, a = j[f'{side}-clavicle'], np.radians(-DROOP * s)
            drop = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
            self.moves[11 + (1 if s > 0 else 2)] = (drop, inner, inner)
            hung = inner + drop @ (sh - inner)
            self.moves[arm] = (up, sh, hung)
            elbow = hung + up @ (el - sh)
            self.moves[arm + 1] = (low, el, elbow)
            thigh, shin = turn(kn - hip, np.array([-0.03 * s, -1, 0.0])), turn(an - kn, np.array([-0.02 * s, -1, 0.0]))
            self.moves[leg] = (thigh, hip, hip)
            knee = hip + thigh @ (kn - hip)
            self.moves[leg + 1] = (shin, kn, knee)
            ankle = knee + shin @ (an - kn)
            # Toes point a little outwards.
            self.moves[leg + 2] = (np.eye(3), an, ankle)
            if s > 0: self.at = dict(shoulder=hung, elbow=elbow, hip=hip, knee=knee, ankle=ankle)
        skin = np.unique(BASE['fvert'][BASE['group'] == GROUPS.index('body')])
        posed = self.bend(body[skin], WEIGHTS[skin])
        self.floor, self.top = posed[:, 1].min(), posed[:, 1].max()
        self.scale = TALL / (self.top - self.floor)
        self.lift = 0.012

    def bend(self, p, w):
        return sum(w[:, i:i + 1] * ((p - a) @ r.T + b) for i, (r, a, b) in enumerate(self.moves))

    def __call__(self, m):
        p, at, k = self.bend(m.pos, m.weights), self.at, self.scale
        arm = m.weights[:, 1:5].sum(1)
        neck = SHOULDER + (self.top - at['shoulder'][1]) * k
        y = np.interp(p[:, 1], [self.floor, at['ankle'][1], at['knee'][1], at['hip'][1], at['shoulder'][1], self.top], [self.lift, ANKLE, KNEE, HIP, SHOULDER, neck])
        y = np.where(p[:, 1] < self.floor, self.lift + (p[:, 1] - self.floor) * k, np.where(p[:, 1] > self.top, neck + (p[:, 1] - self.top) * k, y))
        # Arms keep their own length below the elbow.
        e, s = at['elbow'][1], at['shoulder'][1]
        ya = np.where(p[:, 1] > s, SHOULDER + (p[:, 1] - s) * k, np.where(p[:, 1] > e, ELBOW + (p[:, 1] - e) / (s - e) * (SHOULDER - ELBOW), ELBOW + (p[:, 1] - e) * k))
        y = y * (1 - arm) + ya * arm
        # Facing +x, with the left hand towards -z.
        return Mesh(np.stack([(p[:, 2] - at['hip'][2]) * k, y, -p[:, 0] * k], 1), m.uv, m.tris, m.uvs, m.weights)


# --- Pictures ----------------------------------------------------------------------------------------------------------
# Every picture holds light and dark only, as a share of the tint it is multiplied by: middle grey leaves the tint as it is.

def linear(im): return np.where(im <= 0.04045, im / 12.92, ((im + 0.055) / 1.055) ** 2.4)
def encoded(v): return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - 0.055)
def picture(path, mode='RGB'):
    im = Image.open(DATA / path).convert(mode)
    return np.asarray(im.resize((2048, 2048), Image.BOX) if im.width > 2048 else im).astype(np.float32) / 255
def grey(rgb): return (linear(rgb[..., :3]) @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]


class Atlas:
    def __init__(self):
        self.rgb, self.a = np.full((SIZE, SIZE, 3), 0.5, np.float32), np.ones((SIZE, SIZE), np.float32)
        self.skyline = np.zeros(SIZE, int)

    def place(self, tile, alpha=None):
        """Puts a tile on the sheet with a margin and returns where: x, y, width, height."""
        h, w = tile.shape[:2]
        m = 6
        # As high up the sheet as it fits.
        tops = np.lib.stride_tricks.sliding_window_view(self.skyline, w + 2 * m).max(1)
        x = int(tops.argmin()); y = int(tops[x])
        assert y + h + 2 * m <= SIZE, 'the sheet is full'
        self.skyline[x:x + w + 2 * m] = y + h + 2 * m
        pad = ((m, m), (m, m))
        self.rgb[y:y + h + 2 * m, x:x + w + 2 * m] = np.pad(tile, pad + ((0, 0),), 'edge')
        if alpha is not None: self.a[y:y + h + 2 * m, x:x + w + 2 * m] = np.pad(alpha, pad, 'edge')
        return x + m, y + m, w, h


ATLAS = Atlas()


def tile(image, box, size, alpha=None):
    """Cuts `box` (u0, v0, u1, v1, from the bottom left) out of a picture. Returns a function from old corners to sheet corners."""
    h, w = image.shape[:2]
    u0, v0, u1, v1 = box
    cut = (int(u0 * w), int((1 - v1) * h), int(np.ceil(u1 * w)), int(np.ceil((1 - v0) * h)))
    def fit(a): return np.stack([np.asarray(Image.fromarray(a[..., c].astype(np.float32)).crop(cut).resize(size, Image.LANCZOS)) for c in range(a.shape[2])], 2)
    rgb = fit(np.broadcast_to(image, (h, w, 3)))
    spot = ATLAS.place(np.clip(rgb / 2, 0, 1), None if alpha is None else np.clip(fit(alpha[..., None])[..., 0], 0, 1))
    def to(uv):
        x = spot[0] + (uv[:, 0] - u0) / (u1 - u0) * spot[2]
        y = spot[1] + (v1 - uv[:, 1]) / (v1 - v0) * spot[3]
        return np.stack([x, y], 1) / SIZE
    return to


def spread(image, inside, by=24):
    """Bleeds colour outwards over the empty parts, so edges don't pick up the background."""
    out, known = image * inside[..., None], inside.astype(np.float32)
    for r in (2, 6, by):
        k = gaussian_filter(known, r, truncate=2)
        soft = np.stack([gaussian_filter(out[..., c], r, truncate=2) for c in range(image.shape[2])], 2) / np.maximum(k, 1e-4)[..., None]
        fill = (known == 0) & (k > 1e-3)
        out[fill] = soft[fill]; known[fill] = 1
    out[known == 0] = 1
    return out


def covered(mesh, size):
    """Which pixels of a square picture a mesh uses."""
    im = Image.new('L', (size, size))
    d = ImageDraw.Draw(im)
    for t in mesh.uv[mesh.uvs]: d.polygon([(u * size, (1 - v) * size) for u, v in t], fill=255, outline=255)
    return np.asarray(im) > 0


def bounds(mesh, pad=0.004):
    t = mesh.uv[mesh.uvs].reshape(-1, 2)
    return (max(0, t[:, 0].min() - pad), max(0, t[:, 1].min() - pad), min(1, t[:, 0].max() + pad), min(1, t[:, 1].max() + pad))


# --- Pieces ------------------------------------------------------------------------------------------------------------

PIECES = {}
# How far along the sheet the printed copies of a shirt are from the plain one.
SHIFT = {}


def smooth_normals(pos, tris):
    """Corners in the same place share one direction, so seams in the picture don't show in the light."""
    _, same = np.unique(np.round(pos, 5), axis=0, return_inverse=True)
    same = same.reshape(-1)
    a, b, c = (pos[tris[:, i]] for i in range(3))
    f = np.cross(b - a, c - a)
    n = np.zeros((same.max() + 1, 3))
    for i in range(3): np.add.at(n, same[tris[:, i]], f)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    return n[same]


def limbs(w):
    """Part of the body and how firmly it belongs to it, the way the walk wants them: -1 and 1 legs, -2 and 2 arms, 0 body. Left is negative."""
    k = np.stack([w[:, 0] + w[:, 11:].sum(1), w[:, 1:3].sum(1), w[:, 3:5].sum(1), w[:, 5:8].sum(1), w[:, 8:11].sum(1)], 1)
    limb = k[:, 1:].argmax(1)
    much = k[np.arange(len(k)), limb + 1]
    # Weights rise quickly past the joint, so sleeves and trouser legs turn as one piece.
    much = np.clip((much - 0.08) / 0.84, 0, 1)
    return np.where(much > 0, np.array([-2, 2, -1, 1])[limb], 0), much


def lighter(pos, tris, keep):
    """Fewer triangles, same shape."""
    used, inv = np.unique(tris, return_inverse=True)
    p, _, back = np.unique(np.round(pos[used], 6), axis=0, return_index=True, return_inverse=True)
    t = back.reshape(-1)[inv.reshape(-1)].reshape(-1, 3)
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    q, f = fast_simplification.simplify(p.astype(np.float32), t.astype(np.int32), target_count=max(8, int(len(t) * keep)))
    return q.astype(float), f.astype(int)


def corners(m, uv, keep=1.0):
    """Splits a mesh into the corners a graphics card wants. `uv` holds sheet corners, one per picture corner."""
    if keep < 1:
        pos, tris = lighter(m.pos, m.tris, keep)
        # Each new triangle takes its picture from the old island it lies on.
        _, island = connected_components(coo_matrix((np.ones(len(m.uvs) * 2), (np.concatenate([m.uvs[:, 0], m.uvs[:, 1]]), np.concatenate([m.uvs[:, 1], m.uvs[:, 2]]))), shape=(len(m.uv),) * 2), directed=False)
        place = m.pos[m.tris].reshape(-1, 3); which = m.uvs.reshape(-1); of = island[which]; normal = smooth_normals(m.pos, m.tris)[m.tris].reshape(-1, 3)
        mid = m.pos[m.tris].mean(1)
        home = of.reshape(-1, 3)[cKDTree(mid).query(pos[tris].mean(1))[1], 0]
        tex = np.zeros((len(tris), 3), int)
        for i in np.unique(home):
            mine = np.flatnonzero(of == i)
            tex[home == i] = which[mine[cKDTree(place[mine]).query(pos[tris[home == i]].reshape(-1, 3))[1]]].reshape(-1, 3)
        near = cKDTree(m.pos[np.unique(m.tris)]).query(pos)[1]
        w = m.weights[np.unique(m.tris)[near]]
        n = normal[cKDTree(place).query(pos)[1]]
    else: pos, tris, tex, w, n = m.pos, m.tris, m.uvs, m.weights, smooth_normals(m.pos, m.tris)
    pairs, inv = np.unique(np.stack([tris.reshape(-1), tex.reshape(-1)], 1), axis=0, return_inverse=True)
    v, t = pairs[:, 0], pairs[:, 1]
    part, much = limbs(w[v])
    return dict(pos=pos[v], nor=n[v], uv=uv[t], part=part, much=much, idx=inv.reshape(-1, 3))


def piece(name, m, to, near=1.0, far=0.25):
    uv = to(m.uv)
    PIECES[name] = [corners(m, uv, near), corners(m, uv, far)]
    print(f'{name:18} {len(PIECES[name][0]["idx"]):6} {len(PIECES[name][1]["idx"]):5}')


def shorts(m, hem=0.5):
    """Trousers cut off above the knee."""
    y, short = m.pos[:, 1], m.only((m.pos[m.tris][:, :, 1] > hem).any(1))
    pos = m.pos.copy()
    pos[:, 1] = np.maximum(y, hem)
    # Looser towards the hem.
    side = np.where(pos[:, 2] > 0, 0.09, -0.09)
    pos[:, 2] = side + (pos[:, 2] - side) * (1 + 0.16 * np.clip((0.8 - pos[:, 1]) / 0.3, 0, 1))
    pos[:, 0] *= 1 + 0.16 * np.clip((0.8 - pos[:, 1]) / 0.3, 0, 1)
    return Mesh(pos, short.uv, short.tris, short.uvs, short.weights)


def where(m, box, size):
    """The place on the body that each pixel of a tile covers."""
    w, h = size
    out = np.full((h, w, 3), np.nan)
    at = (m.uv - [box[0], box[1]]) / [box[2] - box[0], box[3] - box[1]] * [w, h]
    for tri, tex in zip(m.tris, m.uvs):
        a, b, c = at[tex]
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        lo, hi = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
        x, y = np.meshgrid(np.arange(max(0, lo[0]), min(w, hi[0])) + 0.5, np.arange(max(0, lo[1]), min(h, hi[1])) + 0.5)
        k1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d
        k2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
        ok = (k1 > -0.08) & (k2 > -0.08) & (k1 + k2 < 1.08)
        p = m.pos[tri[0]] * (1 - k1 - k2)[..., None] + m.pos[tri[1]] * k1[..., None] + m.pos[tri[2]] * k2[..., None]
        out[h - 1 - (y[ok] - 0.5).astype(int), (x[ok] - 0.5).astype(int)] = p[ok]
    return out


def tint(code): return linear(np.array([(code >> 16) & 255, (code >> 8) & 255, code & 255]) / 255)


def hoops(p):
    return np.where((np.floor((p[..., 1] + 0.02) / 0.105) % 2 > 0)[..., None], tint(0xE0AB2E), tint(0x14573A))


def wax(p):
    """A wax print: ringed discs in rows, with small dots between them."""
    u, v = np.arctan2(p[..., 2], p[..., 0] * 1.5) * 0.17 / 0.085, p[..., 1] / 0.085
    row = np.floor(v)
    du, dv = (u + 0.5 * (row % 2)) % 1 - 0.5, v % 1 - 0.5
    r, star = np.hypot(du, dv), np.arctan2(dv, du)
    out = np.broadcast_to(tint(0xC2521F), (*r.shape, 3)).copy()
    out[r < 0.44] = tint(0x1F3F73)
    out[r < 0.31 + 0.06 * np.cos(star * 8)] = tint(0xE9B53A)
    out[r < 0.13] = tint(0xC2521F)
    out[np.hypot(np.abs(du) - 0.5, np.abs(dv) - 0.5) < 0.12] = tint(0xE9B53A)
    return out


def parts(m):
    """Splits a mesh into its separate pieces of cloth, as one label for each triangle."""
    e = np.concatenate([m.tris[:, :2], m.tris[:, 1:]])
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(m.pos),) * 2), directed=False)[1][m.tris[:, 0]]


def split_suit(m):
    """Top and trousers of a suit: a scrap of cloth is trousers when most of it is below the hips."""
    label, high = parts(m), m.pos[m.tris][:, :, 1].mean(1)
    legs = np.zeros(len(m.tris), bool)
    for l in np.unique(label): legs[label == l] = high[label == l].min() < 0.4
    return m.only(~legs), m.only(legs)


def main():
    HEAD, HANDS = (0.632, 0.14, 1.0, 0.83), (0.355, 0.0, 0.775, 0.205)
    faces = {}
    for sex in ('man', 'woman'):
        for tone in ('dark', 'light'):
            im = linear(picture(f'skins/textures/young_{tone}skinned_{"male" if sex == "man" else "female"}_diffuse.png'))
            # The colour of a cheek, which the person's own tone takes the place of.
            im = im / np.median(im[1040:1120, 1790:1850].reshape(-1, 3), 0) / (1.3 if tone == 'light' else 1)
            # MakeHuman's own name is written beside the face.
            im[int(0.74 * len(im)):int(0.88 * len(im)), int(0.96 * len(im)):] = 1
            # Black hair is black on every tone, not the opposite of the skin under it.
            light = im @ np.array([0.2126, 0.7152, 0.0722], np.float32)
            keep = np.clip((light - 0.12) / 0.35, 0, 1)[..., None]
            im = light[..., None] * (1 - keep) + im * keep
            faces[sex, tone] = tile(im, HEAD, (400, 750))
            if (sex, tone) == ('man', 'dark'): hands = tile(im, HANDS, (340, 166))
    flat = tile(np.ones((8, 8, 3), np.float32), (0, 0, 1, 1), (16, 16))
    eye = tile(linear(picture('eyes/materials/brown_eye.png')) * 1.0 / 0.96, (0, 0, 1, 1), (160, 160))

    def bare(uv): return flat(np.full_like(uv, 0.5))
    def palms(uv):
        on = (uv[:, 0] > HANDS[0]) & (uv[:, 0] < HANDS[2]) & (uv[:, 1] < HANDS[3])
        return np.where(on[:, None], hands(uv), bare(uv))

    def shaded(suit, logo=False, name=None):
        """Folds and seams of a suit as light and dark."""
        name = name or suit
        folds = picture(f'clothes/{suit}/{name}_normal.png')
        light = 1 + 1.1 * (folds[..., 1:2] - 0.5) + 0.5 * (folds[..., :1] - 0.5)
        shadow = grey(np.asarray(Image.fromarray((picture(f'clothes/{suit}/{name}_ao.png') * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(9))) / 255)
        return light * (0.35 + 0.65 * shadow ** 0.6)

    tops, jeans = {}, {}
    for sex, plain in (('man', 'male_casualsuit06'), ('woman', 'female_casualsuit01')):
        body = morph('male' if sex == 'man' else 'female', 0.85, 0.05)
        pose = Pose(body)
        print(sex, {k: round((v[1] - pose.floor) * pose.scale, 3) for k, v in pose.at.items()})
        # Skin.
        m = pose(fitted('proxymeshes/male1591' if sex == 'man' else 'proxymeshes/female1605', body, kind='proxy'))
        mid, w = m.pos[m.tris].mean(1), m.weights[m.tris].mean(1)
        arm, leg = w[:, 1:5].sum(1) > 0.5, w[:, 5:11].sum(1) > 0.5
        piece(f'{sex}.hands', m.only(arm & (mid[:, 1] < 0.95)), palms, far=0.2)
        piece(f'{sex}.arms', m.only(arm & (mid[:, 1] >= 0.95) & (mid[:, 1] < 1.3)), bare, far=0.4)
        piece(f'{sex}.legs', m.only(leg & (mid[:, 1] > 0.05) & (mid[:, 1] < 0.72)), bare, far=0.4)
        piece(f'{sex}.ankles', m.only(leg & (mid[:, 1] > 0.05) & (mid[:, 1] < 0.24)), bare, far=0.4)
        # Faces of different people on the same shoulders.
        above = WEIGHTS[:, 11:12]
        for name, look in FACES.items():
            face = morph('male' if sex == 'man' else 'female', **look) + smile(sex)
            shape = body * (1 - above) + (face + (body - face)[JOINT['neck']].mean(0)) * above
            m = pose(fitted('proxymeshes/male1591' if sex == 'man' else 'proxymeshes/female1605', shape, kind='proxy'))
            mid, w = m.pos[m.tris].mean(1), m.weights[m.tris].mean(1)
            m = m.only((w[:, 1:5].sum(1) < 0.5) & (mid[:, 1] > (1.38 if sex == 'man' else 1.445)) & (np.abs(mid[:, 2]) < 0.13))
            # The neck and shoulders are on another part of MakeHuman's picture, which has no detail worth keeping.
            onface = (m.uv[m.uvs][:, :, 0] > 0.632).all(1) & (m.pos[m.tris][:, :, 1].mean(1) > 1.42)
            piece(f'{sex}.head{name}', m.only(onface), faces[sex, 'light' if name in 'BD' else 'dark'], far=0.35)
            piece(f'{sex}.neck{name}', m.only(~onface), bare, far=0.4)
            piece(f'{sex}.eyes{name}', pose(fitted('eyes/low-poly', shape)), eye, far=0.3)
        # Clothes.
        top, legs = split_suit(pose(fitted(f'clothes/{plain}', body)))
        for part, m, size in (('tee', top, (460, 190)), ('jeans', legs, (440, 310))):
            im = shaded(plain)
            if part == 'jeans':
                denim = grey(picture(f'clothes/{plain}/{plain}_diffuse.png'))
                im = im * denim / np.median(denim[1100:1900, 200:600])
            else: im = im * 1.05
            cell, box, near = spread(np.broadcast_to(im, (*im.shape[:2], 3)).astype(np.float32), covered(m, im.shape[0])), bounds(m), min(1, 2600 / len(m.tris))
            to = tile(cell, box, size)
            piece(f'{sex}.{part}', m, to, near=near, far=min(0.25, 420 / len(m.tris)))
            if part == 'jeans': piece(f'{sex}.shorts', shorts(m), to, near=near)
            else:
                # The same shirt, printed.
                place = where(m, box, size)
                on = ~np.isnan(place[..., 0])
                folds = np.stack([np.asarray(Image.fromarray(cell[..., c]).crop((int(box[0] * 2048), int((1 - box[3]) * 2048), int(box[2] * 2048), int((1 - box[1]) * 2048))).resize(size, Image.BOX)) for c in range(3)], 2)
                for name, paint in (('jersey', hoops), ('wax', wax)):
                    printed = spread((paint(np.nan_to_num(place)) * folds).astype(np.float32), on, 6)
                    spot, origin = ATLAS.place(np.clip(printed / 2, 0, 1)), to(np.array([[box[0], box[3]]]))[0] * SIZE
                    SHIFT[f'{sex}.{name}'] = [round(float(spot[0] - origin[0]) / SIZE, 6), round(float(spot[1] - origin[1]) / SIZE, 6)]
        for name, suit in (('sweater', 'male_casualsuit02' if sex == 'man' else 'male_casualsuit02'), ('jacket', 'male_casualsuit05')):
            top, _ = split_suit(pose(fitted(f'clothes/{suit}', body)))
            if name not in tops:
                im = shaded(suit)
                tops[name] = tile(spread(np.broadcast_to(im, (*im.shape[:2], 3)).astype(np.float32), covered(top, im.shape[0])), bounds(top), (460, 310) if name == 'jacket' else (380, 170))
            if name == 'jacket':
                # The shirt under the jacket is the red one in MakeHuman's picture.
                im, label = picture(f'clothes/{suit}/{suit}_diffuse.png'), parts(top)
                mid = (top.uv[top.uvs].mean(1) * [im.shape[1], -im.shape[0]] + [0, im.shape[0]]).astype(int)
                red = gaussian_filter(im[..., 0] - im[..., 1], 20)[mid[:, 1], mid[:, 0]] > 0.04
                under = np.isin(label, [l for l in np.unique(label) if red[label == l].mean() > 0.5])
                piece(f'{sex}.vest', top.only(under), tops[name], far=0.3)
                top = top.only(~under)
            piece(f'{sex}.{name}', top, tops[name], near=min(1, 3200 / len(top.tris)), far=min(0.25, 520 / len(top.tris)))
        shoes = pose(fitted('clothes/shoes01', body))
        # Without the socks.
        shoes = shoes.only(shoes.pos[shoes.tris][:, :, 1].max(1) < 0.108)
        if 'shoe' not in tops:
            im = grey(picture('clothes/shoes01/shoes01_diffuse.png'))
            tops['shoe'] = tile(spread(np.broadcast_to(im / np.median(im[500:900, 300:600]), (*im.shape[:2], 3)).astype(np.float32), covered(shoes, im.shape[0])), bounds(shoes), (256, 256))
        piece(f'{sex}.shoes', shoes, tops['shoe'], near=0.35, far=0.06)
        # Hair.
        for cut in ('afro01', 'short04', 'short02') if sex == 'man' else ('afro01', 'braid01', 'ponytail01', 'bob02', 'long01'):
            m = fitted(f'hair/{cut}', body)
            # Long hair stays with the head rather than swinging with the arms.
            m.weights = np.eye(14)[np.full(len(m.pos), 11)]
            m = pose(m)
            if cut not in tops:
                file = next((DATA / f'hair/{cut}').glob('*_diffuse.png'))
                im = picture(file.relative_to(DATA), 'RGBA')
                lum = grey(im)
                lum = lum / np.median(lum[im[..., 3] > 0.8])
                tops[cut] = tile(np.broadcast_to(np.clip(lum, 0, 2), (*lum.shape[:2], 3)), bounds(m, 0), (240, 240), im[..., 3])
            piece(f'{sex}.{cut}', m, tops[cut], near=min(1, 2800 / len(m.tris)), far=min(0.3, 800 / len(m.tris)))
    save()


def save():
    OUT.mkdir(parents=True, exist_ok=True)
    head, blob = {}, bytearray()
    for name, levels in PIECES.items():
        head[name] = []
        for p in levels:
            n = len(p['pos'])
            assert n < 65536
            head[name].append([n, p['idx'].size, len(blob)])
            blob += np.round(p['pos'] * 16000).clip(-32767, 32767).astype('<i2').tobytes()
            blob += np.round(p['uv'] * 65535).clip(0, 65535).astype('<u2').tobytes()
            blob += p['idx'].astype('<u2').tobytes()
            blob += np.round(p['nor'] * 127).astype('i1').tobytes()
            blob += np.stack([p['part'], np.round(p['much'] * 127)], 1).astype('i1').tobytes()
            blob += b'\0' * (-len(blob) % 4)
    # Kept as JSON, because some hosts only hand out unknown kinds of file as downloads.
    (OUT / 'people.json').write_text(json.dumps({'shift': SHIFT, 'pieces': head, 'data': base64.b64encode(blob).decode()}, separators=(',', ':')))
    rgba = np.concatenate([encoded(ATLAS.rgb), ATLAS.a[..., None]], 2)
    im = Image.fromarray((rgba.clip(0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    im.save(OUT / 'people.webp', quality=82, alpha_quality=70, method=5)
    im.resize((SIZE // 2, SIZE // 2), Image.LANCZOS).save(OUT / 'people-phone.webp', quality=80, alpha_quality=70, method=5)
    for f in OUT.iterdir(): print(f.name, f.stat().st_size)
    print('sheet used to row', ATLAS.skyline.max())


main()
