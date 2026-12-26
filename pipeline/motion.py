"""Turns recorded human motion into the small file that moves the people in the game.

    python3 pipeline/motion.py <folder of .bvh files>

The recordings are from Carnegie Mellon University's motion capture library (mocap.cs.cmu.edu), in Bruce Hahne's BVH
conversion, for example github.com/meshula/cmu-mocap. They aren't committed. README, "How people move", has the terms.
Needs numpy. Writes public/people/motion.json.
"""
import base64
import json
import sys
from pathlib import Path

import numpy as np

BVH = Path(sys.argv[1])
OUT = Path(__file__).parent.parent / 'public' / 'people' / 'motion.json'

# Same order and places as BONES in src/city/skeleton.ts. A body faces +x with its left hand towards -z.
JOINTS = ['Hips', 'Spine', 'Spine1', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']
PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14]
REST = np.array([[0, 0.92, 0], [0, 1.02, 0], [0, 1.2, 0], [0.01, 1.53, 0], [0.015, 1.42, -0.155], [0.015, 1.11, -0.18], [0.02, 0.87, -0.195], [0.015, 1.42, 0.155], [0.015, 1.11, 0.18], [0.02, 0.87, 0.195],
                 [0, 0.92, -0.09], [0, 0.49, -0.097], [0, 0.1, -0.095], [0, 0.92, 0.09], [0, 0.49, 0.097], [0, 0.1, 0.095]])
BELLY, CHEST, HEAD, ARMS, LEGS = 1, 2, 3, (4, 7), (10, 13)
THIGH, SHIN = (np.linalg.norm(REST[b] - REST[a]) for a, b in ((10, 11), (11, 12)))
# From the recordings' directions (facing +z, left is +x) to ours.
AXES = np.array([[0, 0, 1.0], [0, 1, 0], [-1, 0, 0]])
RATE = 12
"""Pictures a second kept of anything that isn't a stride."""
STEPS = 28
"""Pictures kept of one stride."""


# --- Reading -----------------------------------------------------------------------------------------------------------

def euler(z, y, x):
    z, y, x = np.radians([z, y, x])
    o, l = np.zeros_like(z), np.ones_like(z)
    def m(*r): return np.stack(r, -1).reshape(*z.shape, 3, 3)
    return m(np.cos(z), -np.sin(z), o, np.sin(z), np.cos(z), o, o, o, l) @ m(np.cos(y), o, np.sin(y), o, l, o, -np.sin(y), o, np.cos(y)) @ m(l, o, o, o, np.cos(x), -np.sin(x), o, np.sin(x), np.cos(x))


def turn(a, b):
    """The smallest turn that takes direction a to direction b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def about(axis, a):
    """Turns about an upright (1) or forward (0) or sideways (2) axis."""
    c, s = np.cos(a), np.sin(a)
    m = np.zeros(np.shape(a) + (3, 3)); m[..., axis, axis] = 1
    i, j = (axis + 1) % 3, (axis + 2) % 3
    m[..., i, i] = m[..., j, j] = c; m[..., i, j] = -s; m[..., j, i] = s
    return m


class Take:
    """One recording on our own body: how every bone is turned from hanging straight, and where hips and ankles are, 120 times a second."""

    def __init__(self, name):
        head, body = next(BVH.rglob(f'{name}.bvh')).read_text().split('MOTION')
        names, parent, offset, open_, at = [], [], [], [], None
        for p in (l.split() for l in head.splitlines()):
            if not p: continue
            if p[0] in ('ROOT', 'JOINT'): names.append(p[1]); parent.append(open_[-1] if open_ else -1); at = len(names) - 1
            elif p[0] == 'End': at = -9
            elif p[0] == '{': open_.append(at)
            elif p[0] == '}': open_.pop()
            elif p[0] == 'OFFSET' and open_[-1] >= 0: offset.append([float(v) for v in p[1:]])
        rows = np.array([[float(v) for v in r.split()] for r in body.strip().splitlines()[2:]])
        e = rows[:, 3:].reshape(len(rows), -1, 3)
        own = euler(e[..., 0], e[..., 1], e[..., 2])
        G, P = np.zeros_like(own), np.zeros(own.shape[:2] + (3,))
        for j, p in enumerate(parent):
            if p < 0: G[:, j], P[:, j] = own[:, j], rows[:, :3]
            else: G[:, j], P[:, j] = G[:, p] @ own[:, j], P[:, p] + G[:, p] @ np.array(offset[j])
        pick = [names.index(j) for j in JOINTS]
        G, P = AXES @ G[:, pick] @ AXES.T, P[:, pick] @ AXES.T
        # The first picture is a T-pose. Everything is measured from it, then from arms that hang.
        turned = G @ np.swapaxes(G[:1], -1, -2)
        self.rot = np.empty_like(turned[1:])
        for b in range(16):
            tip = {4: 5, 5: 6, 6: 6, 7: 8, 8: 9, 9: 9, 10: 11, 11: 12, 13: 14, 14: 15}.get(b)
            base = {6: 5, 9: 8}.get(b, b)
            back = np.eye(3) if tip is None else turn(REST[tip] - REST[base], P[0, tip] - P[0, base])
            self.rot[:, b] = turned[1:, b] @ back
        P = P[1:]
        long = sum(np.linalg.norm(P[0, b] - P[0, a]) for a, b in ((10, 11), (11, 12)))
        k = (THIGH + SHIN) / long
        hips = (P[:, 10] + P[:, 13]) / 2
        floor = np.percentile(P[:, [12, 15], 1], 2) * k - 0.1
        self.hip = hips * k - [0, floor, 0]
        # Ankles keep their place from their own hip joint, so legs stay as straight as the person's were.
        self.ankle = np.stack([self.hip + (self.rot[:, 0] @ (REST[l] - REST[0])) + (P[:, l + 2] - P[:, l]) * k for l in LEGS], 1)
        self.k = k

    def cut(self, at):
        """Pictures at these moments, in seconds."""
        t = np.clip(np.asarray(at) * 120, 0, len(self.rot) - 1.001)
        i, f = t.astype(int), t % 1
        q = quat(self.rot)
        return Clip(blend(q[i], q[i + 1], f[:, None]), lerp(self.hip[i], self.hip[i + 1], f[:, None]), lerp(self.ankle[i], self.ankle[i + 1], f[:, None, None]))


def lerp(a, b, k): return a + (b - a) * k


def quat(m):
    """x, y, z, w with w never negative."""
    t = np.stack([1 + m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2], 1 - m[..., 0, 0] + m[..., 1, 1] - m[..., 2, 2], 1 - m[..., 0, 0] - m[..., 1, 1] + m[..., 2, 2], 1 + m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2]], -1)
    s = lambda a, b: m[..., a, b] + m[..., b, a]
    d = lambda a, b: m[..., a, b] - m[..., b, a]
    rows = np.stack([np.stack([t[..., 0], s(0, 1), s(0, 2), d(2, 1)], -1), np.stack([s(0, 1), t[..., 1], s(1, 2), d(0, 2)], -1), np.stack([s(0, 2), s(1, 2), t[..., 2], d(1, 0)], -1), np.stack([d(2, 1), d(0, 2), d(1, 0), t[..., 3]], -1)], -2)
    q = np.take_along_axis(rows, t.argmax(-1)[..., None, None], -2)[..., 0, :]
    q = q / np.linalg.norm(q, axis=-1, keepdims=True)
    return q * np.where(q[..., 3:] < 0, -1, 1)


def matrix(q):
    x, y, z, w = np.moveaxis(q, -1, 0)
    return np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1).reshape(*q.shape[:-1], 3, 3)


def blend(a, b, k):
    b = b * np.where((a * b).sum(-1, keepdims=True) < 0, -1, 1)
    q = a + (b - a) * np.asarray(k)[..., None]
    q = q / np.linalg.norm(q, axis=-1, keepdims=True)
    return q * np.where(q[..., 3:] < 0, -1, 1)


class Clip:
    def __init__(self, q, hip, ankle): self.q, self.hip, self.ankle = q, hip, ankle

    def __len__(self): return len(self.q)

    def mixed(self, other, k):
        k = np.asarray(k, float)
        return Clip(blend(self.q, other.q, k[:, None]), lerp(self.hip, other.hip, k[:, None]), lerp(self.ankle, other.ankle, k[:, None, None]))

    def faced(self, yaw, middle):
        """Turned to face forwards, about a middle."""
        m = about(1, -yaw)
        def move(p): return (p - middle) @ m.T
        return Clip(quat(m @ matrix(self.q)), move(self.hip), move(self.ankle))


def heading(rot):
    way = rot[..., :, 0]
    return np.arctan2(-way[..., 2].mean(), way[..., 0].mean())


def level(clip, down=2.0):
    """
    Sets the head straight on the neck. Some of the people had theirs measured turned well to one side, so on the whole
    everyone looks ahead and a little down, and only the movement is kept.
    """
    r = matrix(clip.q[:, HEAD])
    u, _, v = np.linalg.svd(r.mean(0))
    usual = u @ np.diag([1, 1, np.linalg.det(u @ v)]) @ v
    clip.q[:, HEAD] = quat(r @ usual.T @ about(2, np.radians(-down)))
    return clip


# --- Strides -----------------------------------------------------------------------------------------------------------

def stride(name, near=0.5):
    """One stride, from the left heel landing to the next time it lands, going round without a join."""
    t = Take(name)
    go = t.hip[-1] - t.hip[0]
    yaw = np.arctan2(-go[2], go[0])
    way = np.array([np.cos(yaw), 0, -np.sin(yaw)])
    ahead = (t.ankle[:, 0] - t.hip) @ way
    lands = [i for i in range(8, len(ahead) - 8) if ahead[i] == ahead[max(0, i - 20):i + 21].max() and ahead[i] > 0.15]
    best = None
    q = quat(t.rot)
    for a, b in zip(lands, lands[1:]):
        if not 60 < b - a < 170: continue
        gap = (1 - np.abs((q[a] * q[b]).sum(-1))).sum() + 0.02 * abs((a + b) / 2 / len(ahead) - near)
        if best is None or gap < best[0]: best = gap, a, b
    gap, a, b = best
    go = t.hip[b] - t.hip[a]
    yaw = np.arctan2(-go[2], go[0])
    long, u = np.hypot(go[0], go[2]), np.arange(STEPS) / STEPS
    c = t.cut((a + (b - a) * u) / 120)
    # The end leans into how the stride before it ended, so the first picture follows the last.
    room = min(0.4, max(a, len(ahead) - 2 - b) / (b - a))
    if a >= (b - a) * room:
        e = t.cut((a + (b - a) * (u - 1)) / 120); e.hip += go; e.ankle += go
        k = np.clip((u - 1 + room) / room, 0, 1); c = c.mixed(e, k * k * (3 - 2 * k))
    else:
        e = t.cut((a + (b - a) * (u + 1)) / 120); e.hip -= go; e.ankle -= go
        k = np.clip(1 - u / room, 0, 1); c = c.mixed(e, k * k * (3 - 2 * k))
    # Walks on the spot: the ground's own movement is taken out.
    drift = go * u[:, None] * [1, 0, 1]
    c.hip = c.hip - drift; c.ankle = c.ankle - drift[:, None]
    c = c.faced(yaw, c.hip.mean(0) * [1, 0, 1])
    c.hip[:, 0] -= 0.04
    c.ankle[..., 1] += 0.1 - c.ankle[..., 1].min(0)
    print(f'{name:8} stride {long:.2f} m, {long / (b - a) * 120:.2f} m/s, join {gap:.3f}')
    return dict(clip=level(c), stride=long, seconds=(b - a) / 120)


# --- Everything else ---------------------------------------------------------------------------------------------------

def loop(name, start, end, least, sit=None, hands=False, down=4):
    """The stretch between two moments that joins up best with itself, at least `least` seconds long. With `hands`, only the arms have to join up."""
    t = Take(name)
    q = quat(t.rot[::4])
    a, b = np.meshgrid(np.arange(int(max(start, 0.7) * 30), int(end * 30)), np.arange(int(start * 30), min(int(end * 30), len(q))), indexing='ij')
    ok = b - a >= least * 30
    a, b = a[ok], b[ok]
    if hands:
        held = quat(np.swapaxes(t.rot[::4, CHEST:CHEST + 1], -1, -2) @ t.rot[::4, 4:10])
        gap = (1 - np.abs((held[a] * held[b]).sum(-1))).sum(-1)
    else:
        gap = (1 - np.abs((q[a] * q[b]).sum(-1))).sum(-1) + 2 * np.linalg.norm(t.ankle[::4][a] - t.ankle[::4][b], axis=-1).sum(-1)
        # Nobody waiting should turn right round on the spot, since the game says which way they face.
        way = np.unwrap(np.arctan2(-t.rot[::4, 0, 2, 0], t.rot[::4, 0, 0, 0]))
        # Tried in order, best join first, until one keeps facing about the same way.
        order = gap.argsort()[:40000:20]
        spread = np.array([np.ptp(way[a[o]:b[o]]) for o in order])
        gap[order] += 4 * np.maximum(0, spread - 0.5)
        seen = np.full(len(gap), True); seen[order] = False; gap[seen] += 99
    i = gap.argmin()
    a, b = a[i] / 30, b[i] / 30
    n = round((b - a) * RATE); u = np.arange(n) / RATE
    c, e = t.cut(a + u), t.cut(a + u - n / RATE)
    k = np.clip((u - (n / RATE - 0.7)) / 0.7, 0, 1); c = c.mixed(e, k * k * (3 - 2 * k))
    yaw = heading(matrix(c.q[:, [0, CHEST]]))
    c = c.faced(yaw, c.hip.mean(0) * [1, 0, 1])
    if sit is not None:
        c.hip[:, 1] += sit - np.median(c.hip[:, 1])
    else:
        # The recordings put the hip joints a little far forward. Weight belongs over the feet.
        c.hip += (c.ankle.mean((0, 1)) - c.hip.mean(0) + [0.03, 0, 0]) * [1, 0, 1]
    print(f'{name:8} {a:.1f} to {b:.1f} s, join {gap[i]:.3f}')
    return dict(clip=level(c, down), stride=0, seconds=n / RATE)


def once(name, start, end, quick=1.0, yaw=None):
    """Something done once from start to end, such as getting up. It ends facing forwards over the middle, or with `yaw` turned by that much."""
    t = Take(name)
    n = round((end - start) / quick * RATE) + 1
    c = t.cut(start + np.arange(n) / RATE * quick)
    c = c.faced(heading(matrix(c.q[-1:, [0, CHEST]])) if yaw is None else yaw, c.ankle[-1].mean(0) * [1, 0, 1])
    # Nobody's feet end in the air.
    c.ankle[..., 1] += np.linspace(0, 1, n)[:, None] * (0.1 - c.ankle[-1, :, 1])
    print(f'{name:8} once, {n / RATE:.2f} s')
    return dict(clip=c, stride=0, seconds=n / RATE)


def jump(name, start, end, quick):
    """A jump on the spot. How high it goes is left to the game, so the lowest foot stays at the ground and the hips over the middle."""
    made = once(name, start, end, quick)
    c = made['clip']
    up = np.maximum(0, c.ankle[..., 1].min(1) - 0.1)
    c.hip[:, 1] -= up; c.ankle[..., 1] -= up[:, None]
    middle = c.hip * [1, 0, 1]
    c.hip = c.hip - middle; c.ankle = c.ankle - middle[:, None]
    return made


def arms_of(body, other, much=1.0, head=0.0):
    """`body` with the arms of another clip, held the same way against the chest."""
    n = len(body['clip'])
    at = (np.arange(n) * len(other['clip']) / n if len(other['clip']) > n * 1.3 else np.arange(n) * round(n / len(other['clip']) or 1) * len(other['clip']) / n) % len(other['clip'])
    i, f = at.astype(int), at % 1
    o = blend(other['clip'].q[i], other['clip'].q[(i + 1) % len(other['clip'])], f[:, None])
    q = body['clip'].q.copy()
    lean = matrix(q[:, CHEST]) @ np.swapaxes(matrix(o[:, CHEST]), -1, -2)
    for b in range(3, 10): q[:, b] = blend(q[:, b], quat(lean @ matrix(o[:, b])), np.full(n, head if b == HEAD else much))
    return dict(body, clip=Clip(q, body['clip'].hip, body['clip'].ankle))


def joints(clip):
    """Where every joint is."""
    r, p = matrix(clip.q), np.zeros((len(clip), 16, 3))
    p[:, 0] = clip.hip
    for b in range(1, 16): p[:, b] = p[:, PARENT[b]] + r[:, PARENT[b]] @ (REST[b] - REST[PARENT[b]])
    return p


def over_table(made, top=0.8, edge=0.26, elbow_top=0.8):
    """Keeps wrists and elbows above a table that starts `edge` in front of the hips."""
    c = made['clip']
    for last in (False, True):
        p, r = joints(c), matrix(c.q)
        for up in ARMS:
            for i in range(len(c)):
                s, w = p[i, up], p[i, up + 2].copy()
                over = np.clip((w[0] - edge + 0.12) / 0.12, 0, 1)
                w[1] = max(w[1], lerp(w[1], top, over))
                A, B = np.linalg.norm(REST[up + 1] - REST[up]), np.linalg.norm(REST[up + 2] - REST[up + 1])
                to = w - s; d = np.clip(np.linalg.norm(to), 0.12, A + B - 0.004); to /= np.linalg.norm(to)
                along = (A * A + d * d - B * B) / (2 * d); high = np.sqrt(max(0, A * A - along * along))
                bend = p[i, up + 1] - s; bend -= to * (bend @ to); bend /= np.linalg.norm(bend) + 1e-9
                other = np.cross(to, bend) * (1 if (np.cross(to, bend)[2] > 0) == (up == 7) else -1)
                # The elbow swings out until it clears the table too.
                def elbow(a): return s + to * along + (bend * np.cos(a) + other * np.sin(a)) * high
                def cost(a): e = elbow(a); return max(0, elbow_top - e[1]) * np.clip((e[0] - edge + 0.12) / 0.12, 0, 1) * 20 + abs(a)
                e = elbow(min(np.linspace(-0.6, 2.4, 61), key=cost))
                n = s + to * d
                r1 = turn(r[i, up] @ (REST[up + 1] - REST[up]), e - s) @ r[i, up]
                r2 = turn(r[i, up + 1] @ (REST[up + 2] - REST[up + 1]), n - e) @ r[i, up + 1]
                hand = r2 @ r[i, up + 1].T @ r[i, up + 2]
                # Fingers lie along the table rather than through it.
                tip = hand @ np.array([0, -1.0, 0])
                if over > 0.5 and tip[1] < -0.1: hand = turn(tip, np.array([tip[0], -0.1, tip[2]])) @ hand
                c.q[i, up], c.q[i, up + 1], c.q[i, up + 2] = quat(r1), quat(r2), quat(hand)
        # Steady again after all that.
        for _ in range(1 if last else 3):
            for b in range(4, 10):
                q = c.q[:, b]
                c.q[:, b] = blend(q, blend(np.roll(q, 1, 0), np.roll(q, -1, 0), np.full(len(q), 0.5)), np.full(len(q), 0.5))
    return made


SEAT = 0.52
sit = loop('86_15', 17, 50, 11, sit=SEAT, down=8)
eat = loop('80_24', 2, 13.5, 8, down=16)
CLIPS = {
    # Six people's walks and a run.
    'walk0': stride('07_01'), 'walk1': stride('35_01'), 'walk2': stride('39_01'), 'walk3': stride('16_15'), 'walk4': stride('113_25'), 'walk5': stride('136_20'),
    'run': stride('104_37'),
    # Standing about.
    'wait0': loop('111_28', 0.7, 15.5, 9), 'wait1': loop('137_28', 1, 30, 7), 'wait2': loop('40_10', 1, 51, 7), 'wait3': loop('77_02', 0.7, 7.7, 5.5), 'wait4': loop('18_08', 1, 9.5, 7),
    'talk0': loop('19_08', 2, 16.5, 10), 'talk1': loop('80_14', 2, 13.5, 9), 'talk2': loop('18_08', 7, 17, 8),
    # Things people do with their hands.
    'pay': loop('80_06', 1.5, 7, 4), 'serve': loop('80_31', 1.6, 11.5, 8, down=12), 'stir': loop('80_16', 1.8, 9.4, 5, down=16), 'drum': loop('79_18', 1.2, 5.6, 2, down=14),
    'wave': loop('111_37', 0.1, 2.4, 0.8, hands=True), 'carry': loop('111_36', 1, 11, 1.2, hands=True),
    'sit': sit, 'ride': loop('113_15', 2.7, 4.6, 1.5, sit=SEAT), 'eat': over_table(arms_of(sit, eat, 1, 0.5)), 'chat': over_table(dict(sit, clip=Clip(sit['clip'].q.copy(), sit['clip'].hip, sit['clip'].ankle))),
    # Getting up from the front and from the back, picking something up and throwing it.
    'upfront': once('140_01', 1.8, 4.7, 1.35), 'upback': once('140_09', 1.0, 4.7, 1.6), 'pickup': once('137_27', 5.2, 6.8, 1.3, np.radians(-50)), 'throw': once('113_24', 2.0, 3.5, 1.25, 0),
    # Slowed down for more pictures. LEAVES and LANDS in src/player/jump.ts say when the feet leave the ground and come back.
    'jump': jump('16_03', 1.2, 2.65, 0.6),
}

if __name__ == '__main__':
    data, about_ = [], {}
    for name, c in CLIPS.items():
        clip = c['clip']
        # Turns as x, y, z out of 32767, and places in tenths of a millimetre.
        flat = np.concatenate([clip.q[..., :3].reshape(len(clip), -1) * 32767, clip.hip * 1e4, clip.ankle.reshape(len(clip), -1) * 1e4], 1)
        about_[name] = [len(clip), round(c['seconds'], 3), round(float(c['stride']), 3)]
        data.append(np.round(flat).astype('<i2'))
    OUT.write_text(json.dumps(dict(clips=about_, data=base64.b64encode(np.concatenate(data).tobytes()).decode()), separators=(',', ':')) + '\n')
    print(f'{OUT.stat().st_size / 1024:.0f} KB')
