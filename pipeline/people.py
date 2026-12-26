"""Turns MakeHuman's free bodies, clothes and hair into the small files the game draws people from.

    python3 pipeline/people.py <makehuman data folder>
    python3 pipeline/people.py <makehuman data folder> fine

The second is for computers. It makes public/fine/people.webp, the same sheet twice as sharp with more on it, and
public/fine/people-more.json, with more faces, hair and clothes. Both have to be made from the same version of this file.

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
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

DATA = Path(sys.argv[1])
FINE = 'fine' in sys.argv[2:]
OUT = Path(__file__).parent.parent / 'public' / ('fine' if FINE else 'people')
# How many dots the sheet has for each one on the ordinary sheet. Everything keeps its place on it.
SHARP = 2 if FINE else 1
SIZE = 2048 * SHARP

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


# More of them, for computers.
MORE_FACES = {'man': {'E': dict(african=0.15, asian=0.3, old=0.35), 'F': dict(african=1.0, asian=0.0, old=0.3)}, 'woman': {'E': dict(african=0.65, asian=0.15, old=0.2)}}


def smile(sex):
    """The start of a smile."""
    d = np.zeros((N, 3))
    for name, much in (('mouth-corner-puller', 0.62), ('eyebrows-left-inner-up', 0.2), ('eyebrows-right-inner-up', 0.2), ('eyebrows-left-up', 0.25), ('eyebrows-right-up', 0.25), ('eye-left-closure', 0.16), ('eye-right-closure', 0.16)):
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
        # Which squares of 8 dots are taken. Once `late`, tiles also go into the gaps left between others.
        self.taken, self.late = np.zeros((SIZE // 8, SIZE // 8), int), False

    def place(self, tile, alpha=None):
        """Puts a tile on the sheet with a margin and returns where: x, y, width, height."""
        h, w = tile.shape[:2]
        m = 6 * SHARP
        # As high up the sheet as it fits.
        tops = np.lib.stride_tricks.sliding_window_view(self.skyline, w + 2 * m).max(1)
        x = int(tops.argmin()); y = int(tops[x])
        if self.late:
            sums, a, b = np.pad(self.taken, ((1, 0), (1, 0))).cumsum(0).cumsum(1), -(-(h + 2 * m) // 8), -(-(w + 2 * m) // 8)
            free = np.argwhere(sums[a:, b:] - sums[:-a, b:] - sums[a:, :-b] + sums[:-a, :-b] == 0)
            assert len(free), 'the sheet is full'
            y, x = (int(k) * 8 for k in free[0])
        assert y + h + 2 * m <= SIZE, 'the sheet is full'
        self.taken[y // 8:-(-(y + h + 2 * m) // 8), x // 8:-(-(x + w + 2 * m) // 8)] = 1
        self.skyline[x:x + w + 2 * m] = np.maximum(self.skyline[x:x + w + 2 * m], y + h + 2 * m)
        pad = ((m, m), (m, m))
        self.rgb[y:y + h + 2 * m, x:x + w + 2 * m] = np.pad(tile, pad + ((0, 0),), 'edge')
        if alpha is not None: self.a[y:y + h + 2 * m, x:x + w + 2 * m] = np.pad(alpha, pad, 'edge')
        return x + m, y + m, w, h


ATLAS = Atlas()


def tile(image, box, size, alpha=None):
    """Cuts `box` (u0, v0, u1, v1, from the bottom left) out of a picture. Returns a function from old corners to sheet corners."""
    h, w = image.shape[:2]
    size = (size[0] * SHARP, size[1] * SHARP)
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


# --- Faces -------------------------------------------------------------------------------------------------------------

HEAD, FRONT = (0.632, 0.14, 1.0, 0.83), (0.7, 0.355, 0.965, 0.645)
# Which of MakeHuman's skins, brows and lashes each face has.
SKIN = {
    'manA': ('young_darkskinned_male', 'eyebrow008'), 'manB': ('young_lightskinned_male3', 'eyebrow002'), 'manC': ('old_darkskinned_male', 'eyebrow012'), 'manD': ('young_lightskinned_male', 'eyebrow001'),
    'manE': ('middleage_lightskinned_male2', 'eyebrow003'), 'manF': ('middleage_darkskinned_male', 'eyebrow006'), 'womanE': ('middleage_darkskinned_female', 'eyebrow005'),
    'womanA': ('young_darkskinned_female', 'eyebrow002'), 'womanB': ('young_lightskinned_female3', 'eyebrow004'), 'womanC': ('old_darkskinned_female', 'eyebrow001'), 'womanD': ('young_lightskinned_female2', 'eyebrow001'),
}


def skin(name):
    """One of MakeHuman's skins as a share of the colour of its own cheek, which the person's tone takes the place of."""
    n = name[-1] if name[-1].isdigit() else ''
    im, light = linear(picture(f"skins/textures/{name.rstrip('0123456789')}_diffuse{n}.png")), 'light' in name
    im = im / np.median(im[1040:1120, 1790:1850].reshape(-1, 3), 0) / (1.3 if light else 1)
    # MakeHuman's own name is written beside the face.
    im[int(0.74 * len(im)):int(0.88 * len(im)), int(0.96 * len(im)):] = 1
    lum = im @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    # Less of the camera's flash and colour cast, more of the skin's own light and dark.
    im = lum[..., None] + (im - lum[..., None]) * 0.55
    # Skies and flashes leave a blue shine on dark skin.
    if not light: im[..., 2] = np.minimum(im[..., 2], lum * 0.98)
    v, u = np.mgrid[0:len(im), 0:len(im)] / len(im)
    v = 1 - v
    def blob(cu, cv, ru, rv, soft=0.5): return np.clip((1.0 - np.hypot((u - cu) / ru, (v - cv) / rv)) / soft + 0.5, 0, 1)[..., None]
    lips, lids = blob(0.9105, 0.4835, 0.0145, 0.0235), np.maximum(blob(0.8385, 0.538, 0.012, 0.022), blob(0.8385, 0.4745, 0.012, 0.022))
    # The wet line between the lips and the shine on the lids look like teeth and tears from any distance.
    calm = gaussian_filter(np.minimum(lum, 0.9), 5)[..., None]
    if not light: im = im * (1 - lips) + np.minimum(lum[..., None], calm * 1.08) * np.array([1.06, 0.7, 0.68]) * lips
    im = im * (1 - lids) + np.minimum(im, np.minimum(calm, 0.8)) * lids
    # Black hair is black on every tone, not the opposite of the skin under it.
    keep = np.clip((lum - 0.12) / 0.35, 0, 1)[..., None]
    return (lum[..., None] * (1 - keep) + im * keep).astype(np.float32)


def painted(sex, name, m, shape, pose, skins, scalps):
    """The head, with its face on a tile of its own. Brows and lashes are painted on, so they hold up from across the street."""
    key, brow = SKIN[f'{sex}{name}']
    if key not in skins: skins[key] = skin(key)
    # The late ones are a little smaller, to fit in what is left of the sheet.
    big = (310, 340) if ATLAS.late else (384, 420)
    box, size = FRONT, (big[0] * SHARP, big[1] * SHARP)
    h = len(skins[key])
    cut = np.stack([np.asarray(Image.fromarray(skins[key][..., c]).crop((int(box[0] * h), int((1 - box[3]) * h), int(box[2] * h), int((1 - box[1]) * h))).resize(size, Image.LANCZOS)) for c in range(3)], 2)
    place = where(m, box, size)
    on = ~np.isnan(place[..., 0])
    for file, near, much in ((f'eyebrows/{brow}', 0.006, 0.95), ('eyelashes/eyelashes02', 0.0035, 0.8)):
        hairs = pose(fitted(file, shape))
        ink = np.asarray(Image.open(DATA / file / f'{Path(file).name}.png').convert('RGBA').resize((256, 256), Image.LANCZOS)).astype(np.float32)[..., 3] / 255
        spots = where(hairs, (0, 0, 1, 1), (256, 256))
        ok = ~np.isnan(spots[..., 0])
        far, which = cKDTree(spots[ok]).query(np.nan_to_num(place, nan=9), k=4)
        dark = np.zeros(on.shape)
        dark[on] = (ink[ok][which[on]].mean(-1) * np.clip(1.5 - far[on].mean(-1) / near, 0, 1))
        dark = np.clip(gaussian_filter(dark, 0.6 * SHARP) * 1.35, 0, 1)[..., None] * much
        cut = cut * (1 - dark) + 0.07 * dark
    front = tile(cut, (0, 0, 1, 1), big)
    # Triangles wholly inside the front use its tile. The corners they share with the rest are kept twice.
    t = m.uv[m.uvs]
    inside = ((t > [box[0] + 0.004, box[1] + 0.004]) & (t < [box[2] - 0.004, box[3] - 0.004])).all((1, 2))
    n, back = len(m.uv), scalps['young_' + ('dark' if 'dark' in key else 'light') + f"skinned_{'male' if sex == 'man' else 'female' + ('' if 'dark' in key else '2')}"]
    double = Mesh(m.pos, np.concatenate([m.uv, (m.uv - box[:2]) / [box[2] - box[0], box[3] - box[1]]]), m.tris, np.where(inside[:, None], m.uvs + n, m.uvs), m.weights)
    return double, lambda uv: np.concatenate([back(uv[:n]), front(uv[n:])])


# --- Hats, braids and curls ----------------------------------------------------------------------------------------------
# Shaped here on the heads above. Each is a list of (points, triangles, what `limb` says besides, sheet corners).

def skull(points, eye):
    """How far the head reaches in every direction from its middle, as a function of angle round (0 is forward, a quarter turn is right) and angle up."""
    high = points[points[:, 1] > eye - 0.1]
    c = np.array([(high[:, 0].max() + high[:, 0].min()) / 2 - 0.008, eye + 0.015, 0.0])
    d = high - c
    r = np.linalg.norm(d, axis=1)
    # Noses and ears don't push a hat out.
    keep = ~((d[:, 0] > 0.05) & (high[:, 1] < eye + 0.025)) & ~((np.abs(d[:, 2]) > 0.068) & (high[:, 1] < eye + 0.02))
    d, r = d[keep], r[keep]
    A, E = np.meshgrid(np.linspace(0, 2 * np.pi, 96, endpoint=False), np.radians(np.linspace(-60, 90, 61)))
    way = np.stack([np.cos(A) * np.cos(E), np.sin(E), np.sin(A) * np.cos(E)], 2)
    dot = way.reshape(-1, 3) @ (d / r[:, None]).T
    reach = np.where(dot > np.cos(np.radians(9)), r * dot, 0).max(1).reshape(A.shape)
    # Directions with nothing in them take the next row up.
    for i in range(len(reach) - 2, -1, -1): reach[i] = np.where(reach[i] < 0.03, reach[i + 1], reach[i])
    reach = gaussian_filter1d(gaussian_filter1d(reach, 1.6, axis=1, mode='wrap'), 1.4, axis=0, mode='nearest')
    def at(a, e, out=0.0):
        i, j = np.clip((np.degrees(e) + 60) / 2.5, 0, 59.999), (a / (2 * np.pi) * 96) % 96
        i0, j0, fi, fj = i.astype(int), j.astype(int) % 96, i % 1, j % 1
        j1 = (j0 + 1) % 96
        r = (reach[i0, j0] * (1 - fj) + reach[i0, j1] * fj) * (1 - fi) + (reach[i0 + 1, j0] * (1 - fj) + reach[i0 + 1, j1] * fj) * fi + out
        return c + np.stack([np.cos(a) * np.cos(e), np.sin(e), np.sin(a) * np.cos(e)], -1) * r[..., None]
    return at


def grid(points, closed=True):
    """Triangles over rows of points, facing outwards when rows climb and columns turn from front to right."""
    rows, cols = points.shape[:2]
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols if closed else cols - 1), indexing='ij')
    a, b = i * cols + j, i * cols + (j + 1) % cols
    c, d = a + cols, b + cols
    return points.reshape(-1, 3), np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)])


def dome(at, rim, out, rows=16, cols=48):
    """A cap over the skull from a rim, given as height by angle round, up to the crown. `out(a, k)` is how far off the head it sits, with k from 0 at the rim to 1 on top."""
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    up = np.radians(np.linspace(-55, 90, 200))
    heights = at(a[None].repeat(200, 0), up[:, None].repeat(cols, 1))[..., 1]
    low = np.array([up[np.argmax(heights[:, j] >= rim(a[j]))] for j in range(cols)])
    k = np.linspace(0, 1, rows)[:, None]
    e = low + (np.pi / 2 - low) * k
    A, K = a[None].repeat(rows, 0), k.repeat(cols, 1)
    return at(A, e, out(A, K)), A, e


def tubes(paths, radius, sides=5):
    """Round strands along paths, thinner at the end. Sheet corners run round each strand and along it in metres."""
    pos, tris, uv, n = [], [], [], 0
    for path in paths:
        d = np.gradient(path, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
        side = np.cross(d, [0.31, 0.2, 0.93]); side /= np.linalg.norm(side, axis=1, keepdims=True)
        up = np.cross(d, side)
        t = np.linspace(0, 2 * np.pi, sides + 1)
        r = radius * np.interp(np.linspace(0, 1, len(path)), [0, 0.08, 0.85, 1], [0.8, 1, 0.9, 0.45])
        ring = path[:, None] + (side[:, None] * np.cos(t)[None, :, None] + up[:, None] * np.sin(t)[None, :, None]) * r[:, None, None]
        q, f = grid(ring, closed=False)
        long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        pos.append(q); tris.append(f + n); uv.append(np.stack([np.tile(t / (2 * np.pi), len(path)), np.repeat(long, sides + 1)], 1)); n += len(q)
    return np.concatenate(pos), np.concatenate(tris), np.concatenate(uv)


def dressings(sex, points, eye):
    at, out = skull(points, eye), {}
    cos, sin = np.cos, np.sin
    def ease(front, side, back): return lambda a: side + (front - side) * max(0, cos(a)) ** 1.5 + (back - side) * max(0, -cos(a)) ** 1.5
    def plain(p, tris, limb=0.0): return p, tris, np.broadcast_to(limb, len(p)).astype(float), np.full((len(p), 2), 0.5)

    # A knitted beanie with a turned-up edge, loose at the crown.
    def knit(a, k): return 0.011 + 0.007 * (k < 0.27) + 0.022 * np.clip((k - 0.3) / 0.7, 0, 1) ** 1.5 * (0.7 - 0.5 * cos(a) * (1 - k ** 3)) - 0.016 * k ** 7 + 0.0025 * sin(a * 5 + k * 9) * k
    p, a, e = dome(at, ease(eye + 0.047, eye + 0.018, eye - 0.035), knit, rows=20, cols=44)
    under = at(a[:1], e[:1], np.full((1, 44), 0.004))
    out['beanie'] = [plain(*grid(np.concatenate([under, p])))], 1.0

    # A cap: six panels, a button on top and a curved peak.
    def panels(a, k): return 0.012 + 0.014 * np.clip(cos(a), 0, 1) * np.sin(np.pi * np.clip(k * 1.15, 0, 1)) - 0.0022 * (np.abs(((a / (np.pi / 3) + 0.5) % 1) - 0.5) < 0.045)
    rim = ease(eye + 0.05, eye + 0.03, eye + 0.004)
    p, a, e = dome(at, rim, panels, rows=16, cols=72)
    under = at(a[:1], e[:1], np.full((1, 72), 0.003))
    turn_ = np.linspace(-1.12, 1.12, 25)
    root = at(turn_, np.interp(turn_ % (2 * np.pi), a[0], e[0], period=2 * np.pi), np.full(25, 0.011))
    f = turn_ / 1.12
    rows_ = []
    for v in np.linspace(0, 1, 7):
        far = 0.078 * (1 - np.abs(f) ** 2.6) * v
        rows_.append(root + np.stack([far * cos(turn_ * 0.35), 0.004 - 0.016 * v - 0.02 * f ** 2 * v ** 0.5, far * sin(turn_ * 0.35)], 1))
    peak = np.stack(rows_)
    top, facing = grid(peak[:, ::-1] + [0, 0.0025, 0], closed=False)
    low, facing2 = grid(peak - [0, 0.0025, 0], closed=False)
    button = at(np.zeros(1), np.full(1, np.pi / 2), np.full(1, 0.012))[0]
    ball, _, _ = dome(lambda a, e, o=0: button + np.stack([cos(a) * cos(e), sin(e) * 0.6, sin(a) * cos(e)], -1) * 0.009, lambda a: button[1] - 0.002, lambda a, k: 0 * a, rows=4, cols=8)
    out['cap'] = [plain(*grid(np.concatenate([under, p]))), plain(top, upright(top, facing)), plain(low, upright(low, facing2)[:, ::-1]), plain(*grid(ball))], 1.0

    # A bucket hat.
    p, a, e = dome(at, ease(eye + 0.052, eye + 0.04, eye + 0.012), lambda a, k: 0.014 + 0.012 * np.clip(k * 3 - 0.2, 0, 1) * np.clip(2.6 - k * 2.4, 0, 1), rows=14, cols=48)
    edge = p[0] + np.stack([cos(a[0]) * 0.05, np.full(48, -0.036) - 0.006 * cos(2 * a[0]), sin(a[0]) * 0.05], 1)
    brim = np.stack([edge * (1 - v) + p[0] * v + [0, 0.006 * np.sin(np.pi * v), 0] for v in np.linspace(0, 1, 6)])
    q, t = grid(brim)
    out['bucket'] = [plain(*grid(p)), plain(q, t), plain(q - [0, 0.003, 0], t[:, ::-1])], 1.0

    # A doek, wound round the head and knotted above the forehead. Its folds all run to the knot.
    ka, ke = 0.42, np.radians(50)
    knot = np.array([cos(ka) * cos(ke), sin(ke), sin(ka) * cos(ke)])
    s1 = np.cross(knot, [0, 1, 0]); s1 /= np.linalg.norm(s1); s2 = np.cross(s1, knot)
    def folds(a, k):
        e = k * np.pi / 2 * 0.98
        d = np.stack([cos(a) * cos(e), sin(e), sin(a) * cos(e)], -1)
        off, round_ = np.arccos(np.clip(d @ knot, -1, 1)), np.arctan2(d @ s1, d @ s2)
        return 0.013 + 0.02 * np.clip(-cos(a), 0, 1) * np.sin(np.pi * np.clip(k * 0.9 + 0.08, 0, 1)) + 0.0042 * np.sin(round_ * 11 + 1.4 * np.sin(off * 3)) * np.clip(off * 2.5, 0, 1) * np.clip(2.6 - off, 0, 1) * np.clip(k * 6 + 0.25, 0, 1)
    p, a, e = dome(at, ease(eye + 0.062, eye - 0.012, eye - 0.06), folds, rows=26, cols=84)
    under = at(a[:1], e[:1], np.full((1, 84), 0.004))
    middle = at(np.array([ka]), np.array([ke]), np.array([0.026]))[0]
    A, E = np.meshgrid(np.linspace(0, 2 * np.pi, 40, endpoint=False), np.radians(np.linspace(-88, 88, 13)))
    r = 1 + 0.12 * np.sin(A * 5 + E * 2.6)
    ball = middle + (s1 * (cos(A) * cos(E) * r * 0.04)[..., None] + s2 * (sin(A) * cos(E) * r * 0.034)[..., None] + knot * (sin(E) * 0.026)[..., None])
    # Two ends stick out from under the knot.
    ends = []
    for way, long in ((1, 0.07), (-1, 0.058)):
        d = s1 * way * 0.9 + s2 * (0.35 if way > 0 else 0.05); d /= np.linalg.norm(d); w = np.cross(knot, d)
        leaf = np.stack([middle + d * (0.02 + long * v) + w * (f_ * 0.02 * np.sin(np.pi * min(1, 0.25 + 0.72 * v)))+ knot * (0.012 * np.sin(np.pi * v) - 0.012 * v + 0.004 * np.sin(f_ * 7)) for v in np.linspace(0, 1, 6) for f_ in np.linspace(-1, 1, 7)]).reshape(6, 7, 3)
        q, t = grid(leaf, closed=False)
        ends.append(plain(q, outward(q, t, knot)))
    q, t = grid(ball)
    out['doek'] = [plain(*grid(np.concatenate([under, p]))), plain(q, outward(q - middle, t))] + ends, 1.0

    # Short natural hair and a round afro, built from shells that thin out towards the tips.
    hairline = ease(eye + 0.063, eye + 0.004, eye - 0.055)
    for name, thick, shells in (('fade', 0.0025, 1), ('coils', 0.02, 5), ('afro', 0.062, 6)):
        layers = []
        for i in range(shells):
            h = i / max(1, shells - 1)
            rows = 13
            p, _, _ = dome(at, lambda a, h=h: hairline(a) + (0.012 if thick < 0.04 else -0.006) * h, lambda a, k, h=h: 0.0032 + thick * h * (np.clip(0.35 + k * 2.4, 0, 1) if thick < 0.04 else np.clip(0.3 + k * 1.5, 0, 0.78) + 0.34 * k ** 2) * (1 - 0.18 * np.clip(cos(a), 0, 1) * (1 - k)), rows=rows, cols=36)
            q, t = grid(p)
            # How far above the hairline, for the edge to thin out.
            layers.append((q, t, np.full(len(q), h), np.stack([np.repeat(np.linspace(0, 1, rows), 36), np.zeros(len(q))], 1)))
        out[name] = layers, 1.0

    # Cornrows from the hairline to the nape: ridges along the head, with plaits hanging behind.
    N = 11
    a, e = np.meshgrid(np.linspace(-1.75, 1.75, N * 6 + 1), np.linspace(0, 1, 30))
    # `a` goes over the head from ear to ear, and the other from the front to the back.
    hair_ = np.stack([np.cos(e * np.pi * 1.0), np.sin(e * np.pi) * cos(a * 0.92), np.sin(e * np.pi) * sin(a * 0.92)], -1)
    hair_[..., 0] += 0
    round_, up_ = np.arctan2(hair_[..., 2], hair_[..., 0]), np.arcsin(np.clip(hair_[..., 1], -1, 1))
    ridge = np.abs(np.cos(a / 3.5 * np.pi * N))
    p = at(round_, up_, 0.002 + 0.0085 * ridge ** 0.7)
    q, t = grid(p, closed=False)
    line = np.array([hairline(x) for x in round_.reshape(-1)])
    t = t[(q[t][:, :, 1] > line[t] - 0.003).all(1)]
    along = np.stack([a / 3.5 * N + 0.5, e * 0.34], -1).reshape(-1, 2)
    rows_out = [(q, outward(q - at(np.zeros(1), np.zeros(1), np.full(1, -0.5))[0] * 0 - [0, eye, 0], t), np.zeros(len(q)), along)]
    tails = []
    for i in range(N):
        a0 = np.pi + (i - (N - 1) / 2) * 0.2
        start = at(np.array([a0]), np.radians([-24.0]), np.array([0.006]))[0]
        v = np.linspace(0, 1, 8)[:, None]
        tails.append(start + v * [-0.012, 0, 0] + np.stack([-0.018 * np.sin(np.pi * v[:, 0]), -(0.13 + 0.02 * (i % 3)) * v[:, 0], 0 * v[:, 0]], 1))
    q, t, uv = tubes(tails, 0.0072)
    out['cornrows'] = rows_out + [(q, t, np.zeros(len(q)), uv)], 1.0

    # Box braids to the shoulders, and shorter locs.
    for name, many, radius, long in (('braids', 88, 0.0078, 0.27), ('locs', 72, 0.0088, 0.14)):
        paths = []
        for i in range(many):
            # Roots spread evenly over the scalp.
            u = 1 - (i + 0.5) / many * 0.93
            root_e, root_a = np.arcsin(u * 0.985), (i * 2.399963) % (2 * np.pi)
            if at(np.array([root_a]), np.array([root_e]))[0, 1] < hairline(root_a) + 0.008: continue
            signed = (root_a + np.pi) % (2 * np.pi) - np.pi
            # They hang beside and behind the face, never in front of it.
            edge_ = 1.5 if name == 'braids' else 1.28
            end_a = (1 if signed > 0 or (signed == 0 and i % 2) else -1) * max(abs(signed), edge_ + 0.35 * ((i * 7) % 10) / 10)
            v = np.linspace(0, 1, 7)
            down = np.radians(4 if abs(end_a) < 2 else -14)
            along_ = at(signed + (end_a - signed) * v ** 0.8, root_e + (down - root_e) * v ** 1.15, 0.004 - 0.014 * (v == 0) + 0.011 * np.sin(np.pi * np.clip(v * 0.6 + 0.02, 0, 1)) + 0.006 * ((i * 3) % 4) / 4)
            drop = np.linspace(0, 1, 7)[1:, None]
            length = long * (0.86 + 0.14 * ((i * 5) % 7) / 6)
            out_ = np.array([cos(end_a), 0, sin(end_a)])
            hang = along_[-1] + drop * [0, -length, 0] + out_ * (0.012 * np.sin(np.pi * drop * 0.5)) + np.array([-0.03, 0, 0]) * drop
            paths.append(np.concatenate([along_, hang]))
        q, t, uv = tubes(paths, radius, sides=4)
        cap_, a_, e_ = dome(at, lambda a: hairline(a) + 0.002, lambda a, k: 0 * a + 0.003, rows=10, cols=30)
        # The scalp is plaited too, running back from the face, so no bare patch shows between the strands.
        plaits = np.stack([np.abs((a_ + np.pi) % (2 * np.pi) - np.pi) / np.pi * 7.9, e_ * 0.11], -1).reshape(-1, 2)
        q2, t2 = grid(cap_)
        if name == 'braids':
            # What still shows under a hat.
            low = [path[path[:, 1] < eye + 0.028] for path in paths[::2]]
            u, f, uv_ = tubes([path + [0, 0, 0] for path in low if len(path) > 3 and path[0, 0] < 0.05], radius, sides=4)
            out['under'] = [(u, f, np.zeros(len(u)), uv_)], 1.0
        out[name] = [(q2, t2, np.zeros(len(q2)), plaits), (q, t, np.zeros(len(q)), uv)], 1.0
    return out


def upright(p, t):
    """Turns triangles to face up."""
    n = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    return np.where(n[:, 1:2] < 0, t[:, ::-1], t)


def outward(p, t, way=None):
    """Turns triangles to face away from the origin, or towards `way`."""
    n = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    return np.where(((n * (p[t].mean(1) if way is None else way)).sum(1) < 0)[:, None], t[:, ::-1], t)


def made(name, shapes, keep):
    """Stores something shaped here. Its sheet corners aren't places on the sheet: the shader draws hair and cloth from them."""
    levels = []
    for far in (False, True):
        pos, nor, uv, much, idx, n = [], [], [], [], [], 0
        for i, (p, t, h, where_) in enumerate(shapes):
            # From far away a few shells and strands do.
            if far and len(shapes) > 4 and i not in (0, len(shapes) // 2): continue
            m = Mesh(p, where_, t, t, np.eye(14)[np.zeros(len(p), int)])
            c = corners(m, where_, 1.0 if not far else 0.45 if h.max() > 0 else 0.13 if len(t) > 5000 else 0.22 if len(t) > 400 else 1.0)
            pos.append(c['pos']); nor.append(c['nor']); uv.append(c['uv']); idx.append(c['idx'] + n)
            much.append(np.full(len(c['pos']), h.mean()))
            n += len(c['pos'])
        # Room for strands longer than one, and for sides below zero.
        levels.append(dict(pos=np.concatenate(pos), nor=np.concatenate(nor), uv=np.clip(np.concatenate(uv) / 16 + 0.5, 0, 1), part=np.zeros(n), much=np.concatenate(much), idx=np.concatenate(idx)))
    PIECES[name] = levels
    print(f'{name:18} {len(levels[0]["idx"]):6} {len(levels[1]["idx"]):5}')


def main():
    HANDS = (0.355, 0.0, 0.775, 0.205)
    skins = {name: skin(name) for name in ('young_darkskinned_male', 'young_darkskinned_female', 'young_lightskinned_male', 'young_lightskinned_female2')}
    scalps = {k: tile(im, HEAD, (190, 356)) for k, im in skins.items()}
    hands = tile(skins['young_darkskinned_male'], HANDS, (340, 166))
    flat = tile(np.ones((8, 8, 3), np.float32), (0, 0, 1, 1), (16, 16))
    iris = linear(picture('eyes/materials/brown_eye.png'))
    # Dark brown, where MakeHuman's is nearly red.
    red = np.clip((iris[..., :1] - iris[..., 1:2]) / np.maximum(iris[..., :1], 1e-3) * 2 - 0.5, 0, 1)
    iris = iris * (1 - red) + grey(iris) * np.array([1.9, 1.05, 0.55]) * red
    eye = tile(np.clip(iris * np.where(red > 0.2, 1.0, 1.25), 0, 1.6), (0, 0, 1, 1), (160, 160))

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

    def cloth(suit, m, paint=None):
        """Cloth keeps its light and dark in red, and the way its folds and seams tip in green and blue."""
        folds, shade = picture(f'clothes/{suit}/{suit}_normal.png'), shaded(suit)
        if paint is not None: shade = shade * paint
        return spread(np.concatenate([shade, folds[..., :1] * 2, folds[..., 1:2] * 2], 2).astype(np.float32), covered(m, folds.shape[0]))

    def head(sex, name, look, body, pose):
        """A face on the shoulders everybody shares. Returns its eyes, and the corners of its skull."""
        above = WEIGHTS[:, 11:12]
        face = morph('male' if sex == 'man' else 'female', **look) + smile(sex)
        shape = body * (1 - above) + (face + (body - face)[JOINT['neck']].mean(0)) * above
        m = pose(fitted('proxymeshes/male1591' if sex == 'man' else 'proxymeshes/female1605', shape, kind='proxy'))
        mid, w = m.pos[m.tris].mean(1), m.weights[m.tris].mean(1)
        m = m.only((w[:, 1:5].sum(1) < 0.5) & (mid[:, 1] > (1.38 if sex == 'man' else 1.445)) & (np.abs(mid[:, 2]) < 0.13))
        # The neck and shoulders are on another part of MakeHuman's picture, which has no detail worth keeping.
        onface = (m.uv[m.uvs][:, :, 0] > 0.632).all(1) & (m.pos[m.tris][:, :, 1].mean(1) > 1.42)
        piece(f'{sex}.head{name}', *painted(sex, name, m.only(onface), shape, pose, skins, scalps), far=0.35)
        piece(f'{sex}.neck{name}', m.only(~onface), bare, far=0.4)
        eyes = pose(fitted('eyes/low-poly', shape))
        piece(f'{sex}.eyes{name}', eyes, eye, far=0.3)
        return eyes, m.only(onface).pos[np.unique(m.only(onface).tris)]

    def hair(sex, cut, body, pose, size=(300, 300)):
        m = fitted(f'hair/{cut}', body)
        # Long hair stays with the head rather than swinging with the arms.
        m.weights = np.eye(14)[np.full(len(m.pos), 11)]
        m = pose(m)
        if cut not in tops:
            file = next((DATA / f'hair/{cut}').glob('*_diffuse.png'))
            im = picture(file.relative_to(DATA), 'RGBA')
            lum = grey(im)
            lum = lum / np.median(lum[im[..., 3] > 0.8])
            tops[cut] = tile(np.broadcast_to(np.clip(lum, 0, 2), (*lum.shape[:2], 3)), bounds(m, 0), size, im[..., 3])
        piece(f'{sex}.{cut}', m, tops[cut], near=min(1, 2800 / len(m.tris)), far=min(0.3, 800 / len(m.tris)))

    def more(everyone):
        """What only computers get. It comes last, so everything else keeps its place on the sheet, and the largest of it first."""
        ATLAS.late = True
        for sex, *shape in everyone:
            for name, look in MORE_FACES[sex].items(): head(sex, name, look, *shape)
        (_, him, his), (_, her, hers) = everyone
        hair('woman', 'bob01', her, hers, (260, 260))
        m = hers(fitted('clothes/female_elegantsuit01', her))
        label = parts(m)
        # Without the skirt.
        m = m.only(np.isin(label, [l for l in np.unique(label) if m.pos[m.tris[label == l]][..., 1].max() > 1.15]))
        piece('woman.blouse', m, tile(cloth('female_elegantsuit01', m), bounds(m), (300, 160)), near=min(1, 3000 / len(m.tris)), far=min(0.25, 520 / len(m.tris)))
        suit = his(fitted('clothes/male_elegantsuit01', him))
        im = grey(picture('clothes/male_elegantsuit01/male_elegantsuit01_diffuse.png'))
        u, v = suit.uv[suit.uvs].mean(1).T
        # Collar, tie and cuffs are drawn beside the jacket.
        shirt = ((u > 0.34) & (u < 0.49) & (v > 0.82)) | ((u > 0.32) & (u < 0.392) & (v > 0.54)) | ((u > 0.892) & (u < 0.925) & (v > 0.54) & (v < 0.61))
        coat, legs = split_suit(suit.only(~shirt))
        wool = np.clip(im / np.median(im[300:800, 100:500]), 0, 2) ** 0.8
        wool = np.concatenate([wool, np.ones_like(wool), np.ones_like(wool)], 2)
        for name, m, size in (('suit', coat, (260, 120)), ('slacks', legs, (150, 110))):
            piece(f'man.{name}', m, tile(spread(wool, covered(m, 2048)), bounds(m), size), near=min(1, 3400 / len(m.tris)), far=min(0.25, 520 / len(m.tris)))
        m = suit.only(shirt)
        piece('man.collar', m, tile(np.clip(im * 1.7, 0, 2), bounds(m), (90, 130)))
        m = his(fitted('clothes/fedora01', him, name='fedora'))
        made('man.fedora', [(m.pos, m.tris, np.zeros(len(m.pos)), np.full((len(m.pos), 2), 0.5))], 1.0)

    tops, jeans, everyone = {}, {}, []
    for sex, plain in (('man', 'male_casualsuit06'), ('woman', 'female_casualsuit01')):
        body = morph('male' if sex == 'man' else 'female', 0.85, 0.05)
        pose = Pose(body)
        print(sex, {k: round((v[1] - pose.floor) * pose.scale, 3) for k, v in pose.at.items()})
        # Skin.
        m = pose(fitted('proxymeshes/male1591' if sex == 'man' else 'proxymeshes/female1605', body, kind='proxy'))
        mid, w = m.pos[m.tris].mean(1), m.weights[m.tris].mean(1)
        arm, leg = w[:, 1:5].sum(1) > 0.5, w[:, 5:11].sum(1) > 0.5
        both = m.only(arm & (mid[:, 1] < 0.95))
        # MakeHuman's hands look like mittens at this height, so they shrink a little towards the wrist.
        both.pos = both.pos.copy()
        side = both.pos[:, 2] > 0
        for one in (side, ~side):
            use = np.intersect1d(np.unique(both.tris), np.flatnonzero(one)); high = both.pos[use]; wrist = high[high[:, 1] > high[:, 1].max() - 0.012].mean(0)
            k = 1 - 0.13 * np.clip((wrist[1] - both.pos[one][:, 1:2]) / 0.04, 0, 1)
            both.pos[one] = wrist + (both.pos[one] - wrist) * k
        piece(f'{sex}.hands', both, palms, far=0.2)
        piece(f'{sex}.arms', m.only(arm & (mid[:, 1] >= 0.95) & (mid[:, 1] < 1.3)), bare, far=0.4)
        piece(f'{sex}.legs', m.only(leg & (mid[:, 1] > 0.05) & (mid[:, 1] < 0.72)), bare, far=0.4)
        piece(f'{sex}.ankles', m.only(leg & (mid[:, 1] > 0.05) & (mid[:, 1] < 0.24)), bare, far=0.4)
        # Faces of different people on the same shoulders.
        skulls = []
        for name, look in FACES.items():
            eyes, points = head(sex, name, look, body, pose)
            skulls.append(points)
        looks_out = eyes.pos[:, 1].mean()
        for name, (shapes, keep) in dressings(sex, np.concatenate(skulls), looks_out).items(): made(f'{sex}.{name}', shapes, keep)
        # Clothes.
        top, legs = split_suit(pose(fitted(f'clothes/{plain}', body)))
        for part, m, size in (('tee', top, (460, 190)), ('jeans', legs, (440, 310))):
            denim = None
            if part == 'jeans':
                denim = grey(picture(f'clothes/{plain}/{plain}_diffuse.png'))
                denim = (denim / np.median(denim[1100:1900, 200:600])) ** 0.75
            near = min(1, 2600 / len(m.tris))
            to = tile(cloth(plain, m, denim), bounds(m), size)
            piece(f'{sex}.{part}', m, to, near=near, far=min(0.25, 420 / len(m.tris)))
            if part == 'jeans': piece(f'{sex}.shorts', shorts(m), to, near=near)
        for name, suit in (('sweater', 'male_casualsuit02' if sex == 'man' else 'male_casualsuit02'), ('jacket', 'male_casualsuit05'), ('shirt', 'male_casualsuit03')):
            top, _ = split_suit(pose(fitted(f'clothes/{suit}', body)))
            if name not in tops:
                tops[name] = tile(cloth(suit, top), bounds(top), (460, 310) if name == 'jacket' else (460, 230))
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
        for cut in ('short04', 'short02') if sex == 'man' else ('ponytail01', 'long01'):
            hair(sex, cut, body, pose)
        everyone.append((sex, body, pose))
    if FINE: more(everyone)
    save()


# Made, but worn by nobody yet. Take a name out of here before using it in `loft.ts`.
SPARE = {'man.afro', 'man.braids', 'man.cornrows', 'man.under', 'man.short04', 'woman.coils', 'woman.locs', 'woman.ponytail01'}


def packed(pieces):
    head, blob = {}, bytearray()
    for name, levels in pieces.items():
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
    return json.dumps({'pieces': head, 'data': base64.b64encode(blob).decode()}, separators=(',', ':'))


# What `LOOKS` in `loft.ts` wears on computers and nowhere else.
MORE = ['man.headE', 'man.neckE', 'man.eyesE', 'man.headF', 'man.neckF', 'man.eyesF', 'woman.headE', 'woman.neckE', 'woman.eyesE', 'man.collar', 'man.suit', 'man.slacks', 'man.fedora', 'man.cornrows', 'man.afro', 'man.short04', 'woman.blouse', 'woman.bob01', 'woman.coils', 'woman.locs', 'woman.ponytail01']


def save():
    OUT.mkdir(parents=True, exist_ok=True)
    if FINE:
        rgba = np.concatenate([encoded(ATLAS.rgb), ATLAS.a[..., None]], 2)
        Image.fromarray((rgba.clip(0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(OUT / 'people.webp', quality=80, alpha_quality=70, method=5)
        (OUT / 'people-more.json').write_text(packed({name: PIECES[name] for name in MORE}))
        for f in ('people.webp', 'people-more.json'): print(f, (OUT / f).stat().st_size)
        print('sheet used to row', ATLAS.skyline.max() / SHARP)
        return
    for name in SPARE: del PIECES[name]
    # Kept as JSON, because some hosts only hand out unknown kinds of file as downloads.
    (OUT / 'people.json').write_text(packed(PIECES))
    rgba = np.concatenate([encoded(ATLAS.rgb), ATLAS.a[..., None]], 2)
    im = Image.fromarray((rgba.clip(0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    im.save(OUT / 'people.webp', quality=82, alpha_quality=70, method=5)
    im.resize((SIZE * 3 // 4, SIZE * 3 // 4), Image.LANCZOS).save(OUT / 'people-phone.webp', quality=80, alpha_quality=70, method=5)
    for f in OUT.iterdir(): print(f.name, f.stat().st_size)
    print('sheet used to row', ATLAS.skyline.max())


main()
