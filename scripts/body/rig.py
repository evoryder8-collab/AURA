"""Prepares the figures to move, so the movement cards can pose them live.

  python3 scripts/body/rig.py [--draft]        (needs numpy, scipy, Node and Blender; run it after pack_glb.py, as often as you like)

It reads public/models/body-<figure>.glb and leaves it alone. It writes the rest positions of the joints to
src/features/body/joints-<figure>.json, and public/models/move-<figure>.bin: which joints carry each vertex, and how skin, cloth
and shade settle at a few angles of every movement. The poses themselves are the app's own, src/features/body/pose.ts: run this
again after changing them. `--draft` leaves out the shade, which takes most of the time, to try things quickly.

Plain linear skinning collapses where a joint turns far, so no vertex ever hangs between two bones that are far apart in
angle: every limb is a ladder of joints, each a small step further than the one before, and a vertex belongs to two
neighbouring rungs. Which rungs is read from smooth fields over the skin (`ladder` below).
Axes are those of the model: +Y up, facing +Z, the figure's own left +X, metres.
"""

import gzip
import json
import os
import struct
import subprocess
import sys
import tempfile

import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
TYPES = {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1", 5120: "i1"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

# Rungs of each ladder, in the order of the joint indices (see pose.ts). The spine's are levels between its landmarks.
SPINE = ["pelvis", "lumbar1", "lumbar2", "lumbar3", "lumbar4", "thorax1", "thorax2", "thorax", "neck1", "neck2", "neck3", "neck4", "skull"]
ARM = ["girdle1", "girdle", "shoulder1", "shoulder2", "shoulder3", "arm", "arm1", "arm2", "elbow", "forearm", "forearm1", "forearm2", "wrist", "hand"]
LEG = ["hip1", "hip2", "thigh", "knee", "shin", "ankle", "foot"]
NAMES = SPINE + [f"{n}.{s}" for s in "LR" for n in ARM] + [f"{n}.{s}" for s in "LR" for n in LEG]
AT = {name: i for i, name in enumerate(NAMES)}

# Landmarks on the figure's left. Elbow, wrist, knee and ankle are refined to the middle of the limb there.
MARKS = {
    "female": dict(
        shoulder=(0.137, 1.288, -0.010), elbow=(0.186, 1.050, -0.030), wrist=(0.255, 0.830, 0.012), fingers=(0.278, 0.660, 0.068),
        sternum=(0.020, 1.325, 0.030), hip=(0.085, 0.850, 0.004), knee=(0.108, 0.452, -0.012), ankle=(0.112, 0.080, -0.045),
        # Middle of the spine: (height, depth).
        spine=[(0.90, -0.005), (0.95, 0.000), (1.00, 0.012), (1.05, 0.024), (1.10, 0.012), (1.15, -0.010), (1.25, -0.030), (1.35, -0.020), (1.40, 0.005), (1.45, 0.026), (1.50, 0.032)],
        levels=(0.900, 1.130, 1.350, 1.468)),
    "male": dict(
        shoulder=(0.190, 1.322, -0.012), elbow=(0.255, 1.075, -0.010), wrist=(0.305, 0.865, 0.060), fingers=(0.312, 0.692, 0.116),
        sternum=(0.022, 1.355, 0.030), hip=(0.092, 0.865, 0.006), knee=(0.130, 0.440, -0.020), ankle=(0.143, 0.080, -0.055),
        spine=[(0.90, -0.010), (0.95, -0.006), (1.00, -0.006), (1.05, -0.006), (1.10, -0.010), (1.20, -0.030), (1.30, -0.042), (1.40, -0.026), (1.45, 0.004), (1.50, 0.018), (1.56, 0.024)],
        levels=(0.920, 1.150, 1.392, 1.522)),
}


def solver(K):
    """Solves for a symmetric matrix, many times over."""
    return splu(K.tocsc(), permc_spec="MMD_AT_PLUS_A", diag_pivot_thresh=0.0, options={"SymmetricMode": True}).solve


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ the file


class Glb:
    def __init__(self, path):
        data = open(path, "rb").read()
        size = struct.unpack("<I", data[12:16])[0]
        self.path, self.json, self.blob = path, json.loads(data[20:20 + size]), data[28 + size:]
        self.primitive = self.json["meshes"][0]["primitives"][0]

    def read(self, accessor):
        a = self.json["accessors"][accessor]
        view, dtype, n = self.json["bufferViews"][a["bufferView"]], np.dtype(TYPES[a["componentType"]]), WIDTH[a["type"]]
        width = dtype.itemsize * n
        stride = view.get("byteStride", width)
        raw = np.frombuffer(self.blob, np.uint8, stride * (a["count"] - 1) + width, view["byteOffset"])
        return np.lib.stride_tricks.as_strided(raw, (a["count"], width), (stride, 1)).copy().view(dtype).reshape(-1, n)

# ------------------------------------------------------------------ joints


def middle(P, T, p, axis, radius):
    """Centre of the limb's outline where the plane through `p` across `axis` cuts it."""
    axis = axis / np.linalg.norm(axis)
    for _ in range(4):
        d = (P - p) @ axis
        a, b = T, np.roll(T, -1, 1)
        hit = d[a] * d[b] < 0
        a, b = a[hit], b[hit]
        t = (d[a] / (d[a] - d[b]))[:, None]
        q = P[a] + t * (P[b] - P[a])
        q = q[np.linalg.norm(q - p, axis=1) < radius]
        p = (q.min(0) + q.max(0)) / 2
    return p


def landmarks(P, T, limb, figure):
    m = {k: np.array(v) if isinstance(v, tuple) else v for k, v in MARKS[figure].items()}
    left = lambda channel: T[(limb[T, channel] > 0.6).all(1)]  # noqa: E731
    arm, leg = left(0), left(1)
    for name, faces, along, radius in (("elbow", arm, m["wrist"] - m["shoulder"], 0.075), ("wrist", arm, m["wrist"] - m["elbow"], 0.05),
                                       ("knee", leg, m["ankle"] - m["hip"], 0.09), ("ankle", leg, m["ankle"] - m["knee"], 0.07)):
        found = middle(P, faces, m[name], along, radius)
        assert np.linalg.norm(found - m[name]) < 0.035, (figure, name, found, m[name])
        m[name] = found
    return m


def level(P, m):
    """How far up the spine a point belongs: ribs and neck slope down towards the front."""
    pelvis, waist, neck, _ = m["levels"]
    return P[:, 1] + 0.5 * ease(pelvis + 0.03, waist + 0.08, P[:, 1]) * P[:, 2]


def spine_levels(m):
    pelvis, waist, neck, skull = m["levels"]
    return np.concatenate([np.linspace(pelvis, waist, 5), np.linspace(waist, neck, 4)[1:], np.linspace(neck, skull, 6)[1:]])


def spine_joints(m):
    """The middle of the spine at each rung's level."""
    y = np.linspace(m["spine"][0][0], m["spine"][-1][0], 2000)
    z = np.interp(y, *np.array(m["spine"]).T)
    z = np.convolve(np.pad(z, 60, mode="edge"), np.hanning(121) / np.hanning(121).sum(), "valid")
    P = np.stack([np.zeros_like(y), y, z], 1)
    return P[np.abs(level(P, m)[:, None] - spine_levels(m)).argmin(0)]


# ------------------------------------------------------------------ fields over the skin


class Surface:
    """Skin, cloth and hair as one sheet: vertices in the same place are one, and a hem hangs on the skin beneath it."""

    def __init__(self, P, T, N, worn):
        _, first, self.of = np.unique(np.round(P * 1e5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
        self.of = self.of.ravel()
        self.P, T, n = P[first], self.of[T], len(first)
        T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]
        rows, cols, weights = [], [], []
        area = np.zeros(n)
        for k in range(3):
            i, j, o = T[:, k], T[:, (k + 1) % 3], T[:, (k + 2) % 3]
            u, v = self.P[i] - self.P[o], self.P[j] - self.P[o]
            cross = np.linalg.norm(np.cross(u, v), axis=1)
            cot = np.clip((u * v).sum(1) / np.maximum(cross, 1e-12), 0.02, 8) / 2
            rows += [i, j]
            cols += [j, i]
            weights += [cot, cot]
            area += np.bincount(i, cross / 6, n)
        out = np.stack([np.bincount(self.of, N[:, c], n) for c in range(3)], 1)
        out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
        self.cloth = cloth = np.bincount(self.of, worn, n) / np.bincount(self.of, minlength=n) > 0.5
        for one, other in ((cloth, ~cloth), (~cloth, cloth)):
            here, there = np.nonzero(one)[0], np.nonzero(other)[0]
            near, at = cKDTree(self.P[there]).query(self.P[here], 4, distance_upper_bound=0.009)
            ok = np.isfinite(near)
            here, there = np.repeat(here[:, None], 4, 1)[ok], there[at[ok]]
            ok = (out[here] * out[there]).sum(1) > 0.4          # an arm that rests against the cloth is not worn under it
            here, there = here[ok], there[ok]
            rows += [here, there]
            cols += [there, here]
            weights += [np.full(len(here), 2.0)] * 2
        W = coo_matrix((np.concatenate(weights), (np.concatenate(rows), np.concatenate(cols))), (n, n)).tocsr()
        self.L = diags(np.asarray(W.sum(1)).ravel()) - W
        self.M = np.maximum(area, 1e-7)

    def bend(self, value, held, stiff=1e-3):
        """The smoothest field that takes `value` where `held`: a bent thin plate, so it leaves the held parts without a crease."""
        free = ~held
        K = (self.L @ diags(1 / self.M) @ self.L + stiff / self.M.mean() * self.L).tocsc()
        out = np.where(held, value, 0.0)
        rhs = -(K[free][:, held] @ out[held])
        out[free] = solver(K[free][:, free] + diags(np.full(free.sum(), 1e-12)))(rhs)
        return np.clip(out, 0, 1)

    def soften(self, value, metres):
        """Smooths values over about that distance."""
        return solver(diags(self.M) + metres ** 2 / 2 * self.L)(self.M * value)


# ------------------------------------------------------------------ weights


def rungs(position, count):
    """Two neighbouring rungs of a ladder and their shares, for positions from 0 to count - 1."""
    low = np.clip(np.floor(position).astype(int), 0, count - 2)
    share = np.clip(position - low, 0, 1)
    out = np.zeros((len(position), count))
    out[np.arange(len(low)), low] = 1 - share
    out[np.arange(len(low)), low + 1] = share
    return out


def along(P, a, b):
    """0 at `a`, 1 at `b`, measured along the line between them."""
    d = b - a
    return (P - a) @ d / (d @ d)


def girdle_and_arm(S, limb, m, reach):
    """Shares of the shoulder girdle and of the upper arm."""
    P = S.P
    down = along(P, m["shoulder"], m["elbow"]) * np.linalg.norm(m["elbow"] - m["shoulder"])
    far = np.linalg.norm(P - m["shoulder"], axis=1)
    on_arm = (limb > 0.5) & (down > 0.0)
    own = on_arm & (down > reach * 1.35)
    rest = ~on_arm & ((far > reach) | (P[:, 0] < 0.3 * m["shoulder"][0]))
    share = S.bend(own.astype(float), own | rest)

    x, y = P[:, 0], P[:, 1]
    low = m["shoulder"][1] - 0.115 - 0.075 * ease(0.02, -0.05, P[:, 2])          # the blade reaches further down the back
    band = S.cloth & (y < m["shoulder"][1] - 0.1)                                  # the top's band sits on the ribs
    fixed = (x < 0.035) | (y < low) | band | (y > m["levels"][2] + 0.06) | (limb < -0.01)
    girdle = S.bend((~fixed).astype(float), fixed | own | (on_arm & (down > 0.4 * reach)))
    return np.maximum(girdle, share), share


def weights(S, limb, m, figure):
    part = lambda channel: np.bincount(S.of, limb[:, channel], len(S.P)) / np.bincount(S.of, minlength=len(S.P))  # noqa: E731
    arms, legs = part(0), part(1)
    n = len(S.P)
    W = np.zeros((n, len(NAMES)))

    lv = spine_levels(m)
    height = S.soften(level(S.P, m), 0.012)
    spine = rungs(np.interp(height, lv, np.arange(len(lv))), len(lv))
    # Arms hang from the top of the ribcage as a whole, however low the hand is.
    reach = {"female": 0.105, "male": 0.135}[figure]
    taken = np.zeros(n)
    for side, sign in (("L", 1.0), ("R", -1.0)):
        flip = np.array([sign, 1, 1])
        Q = S.P * flip
        half = Surface.__new__(Surface)
        half.P, half.L, half.M, half.of, half.cloth = Q, S.L, S.M, S.of, S.cloth
        girdle, share = girdle_and_arm(half, arms * sign, m, reach)
        inner = Q[:, 0] > 0
        girdle, share = girdle * inner, share * inner

        upper = np.linalg.norm(m["elbow"] - m["shoulder"])
        u = along(Q, m["shoulder"], m["elbow"]) * upper
        f = along(Q, m["elbow"], m["wrist"]) * np.linalg.norm(m["wrist"] - m["elbow"])
        # Past the shoulder: the upper arm twists on its way down, then the elbow bends, then the forearm turns.
        bent = (u - upper + f) / 2 / 0.036             # the plane that halves the elbow
        elbow = ease(-1, 1, bent)
        run = np.where(elbow <= 0, 2 * ease(0.7 * reach, upper - 0.055, u), 0)
        run = np.where(elbow > 0, 2 + 2 * elbow, run)
        run = np.where(elbow >= 1, 4 + 2 * np.clip((f - 0.045) / (np.linalg.norm(m["wrist"] - m["elbow"]) - 0.080), 0, 1), run)
        run = np.where(run >= 6, 6 + 2 * ease(-0.028, 0.022, f - np.linalg.norm(m["wrist"] - m["elbow"])), run)
        run = np.clip(half.soften(np.where(arms * sign > 0.5, run, 0), 0.006), 0, 8)

        ladder = rungs(4 * share, 5)                   # girdle .. arm in four steps
        belt = rungs(2 * girdle, 3)                    # ribs .. girdle in two
        at = AT[f"girdle1.{side}"]
        W[:, at] += ladder[:, 0] * belt[:, 1]
        W[:, at + 1] += ladder[:, 0] * belt[:, 2]
        W[:, at + 2:at + 5] += ladder[:, 1:4]
        W[:, at + 5:at + 14] += ladder[:, 4:5] * rungs(run, 9)
        taken += 1 - ladder[:, 0] * belt[:, 0]

        # Leg: the crease of the hip runs from the groin up to the hip bone, and the seat stretches further down.
        hip, knee, ankle = m["hip"], m["knee"], m["ankle"]
        crease = Q[:, 1] - hip[1] - 0.10 * np.clip((Q[:, 0] - hip[0]) / 0.08, -1, 1) * ease(-0.02, 0.05, Q[:, 2]) * 0.5
        low = 1 - ease(-0.120, 0.045, crease - 0.02 * ease(-0.02, 0.06, Q[:, 2]))
        side_of = ease(-0.012, 0.012, Q[:, 0])
        hang = low * side_of * (np.abs(arms) < 0.5)
        t = along(Q, hip, knee)
        s = along(Q, knee, ankle)
        shin_run = np.linalg.norm(ankle - knee)
        step = ease(-0.055, 0.055, (t - 1) * np.linalg.norm(knee - hip) / 2 + s * shin_run / 2)
        foot = ease(-0.035, 0.030, ankle[1] + 0.005 - Q[:, 1] + 0.35 * (Q[:, 2] - ankle[2]))
        run = np.where(step < 1, 2 * step, 2 + 2 * foot)
        at = AT[f"hip1.{side}"]
        leg = rungs(3 * hang, 4)
        W[:, at:at + 2] += leg[:, 1:3]
        W[:, at + 2:at + 7] += leg[:, 3:4] * rungs(run, 5)
        taken += 1 - leg[:, 0]
    W[:, :len(SPINE)] = spine * np.clip(1 - taken, 0, 1)[:, None]
    return W[S.of]


def pack(W):
    """The four largest shares per vertex, in bytes that add up to 255."""
    order = np.argsort(-W, axis=1, kind="stable")[:, :4]
    w = np.take_along_axis(W, order, 1)
    print(f"  largest share left out {(W.sum(1) - w.sum(1)).max():.3f}")
    w = w / w.sum(1, keepdims=True) * 255
    low = np.floor(w)
    missing = (255 - low.sum(1)).astype(int)
    rank = np.argsort(np.argsort(-(w - low), axis=1, kind="stable"), axis=1)
    w = low + (rank < missing[:, None])
    order[w == 0] = 0
    assert (w.sum(1) == 255).all()
    return order, w


# ------------------------------------------------------------------ flesh: what no blend of joints can do


def posed(P, W, M):
    """Plain blend of the joints: vertices, and each vertex's own 3 x 3."""
    B = np.einsum("vj,jrc->vrc", W, M)
    return np.einsum("vrc,vc->vr", B[:, :, :3], P) + B[:, :, 3], B[:, :, :3]


BOUND = 0.002
# Metres by which the body may leave the plain blend of its joints: bones hold, flesh around a joint finds its own shape.
LOOSE = {"girdle1": 0.05, "girdle": 0.05, "shoulder1": 0.25, "shoulder2": 0.25, "shoulder3": 0.25, "arm": BOUND, "arm1": 0.006, "elbow": 0.02,
         "hip1": 0.06, "hip2": 0.06, "lumbar1": 0.03, "lumbar2": 0.03, "lumbar3": 0.03, "lumbar4": 0.03, "thorax1": 0.01, "thorax2": 0.006,
         "neck1": 0.03, "neck2": 0.03, "neck3": 0.03, "neck4": 0.02}
CELL = 0.014               # metres between the points inside the body
BONE = 0.02                # metres: what turns with the upper arm's bone as one piece
FIRM = 0.6                 # how strongly they hold together, beside the skin's 1


def filling(S, N):
    """A lattice of points inside the body and the links between them and to the skin: vertices first, then the lattice."""
    skin = cKDTree(S.P)
    normal = np.stack([np.bincount(S.of, N[:, c], len(S.P)) for c in range(3)], 1)

    def inside(p, deep):
        far, near = skin.query(p)
        return ((S.P[near] - p) * normal[near]).sum(1) > deep * np.maximum(far, 1e-9)

    low = S.P.min(0) - CELL
    shape = np.ceil((S.P.max(0) + CELL - low) / CELL).astype(int)
    cells = np.stack(np.meshgrid(*map(np.arange, shape), indexing="ij"), -1).reshape(-1, 3)
    far = skin.query(low + cells * CELL)[0]
    cells = cells[far > 0.4 * CELL]
    cells = cells[inside(low + cells * CELL, 0.5)]
    P = low + cells * CELL
    number = np.full(shape + 2, -1)
    number[tuple(cells.T)] = np.arange(len(cells))
    i, j, w = [], [], []
    for step in [(a, b, c) for a in (0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1) if (a, b, c) > (0, 0, 0) and abs(a) + abs(b) + abs(c) < 3]:
        there = number[tuple((cells + step).T)]
        here = np.nonzero(there >= 0)[0]
        here = here[inside((P[here] + P[there[here]]) / 2, 0.0)]                  # not across the gap between arm and chest
        i.append(here + len(S.P))
        j.append(there[here] + len(S.P))
        w.append(np.full(len(here), FIRM / np.abs(step).sum()))
    far, near = cKDTree(P).query(S.P, 4, distance_upper_bound=2.2 * CELL)
    here, k = np.nonzero(np.isfinite(far))
    there = near[here, k]
    ok = ((S.P[here] - P[there]) * normal[here]).sum(1) > 0
    i.append(here[ok])
    j.append(there[ok] + len(S.P))
    w.append(np.full(ok.sum(), FIRM / 4))
    return P, np.concatenate(i), np.concatenate(j), np.concatenate(w)


class Flesh:
    """Lets skin and cloth around a joint keep their own lengths while the bones turn ("as rigid as possible", with
    rotations that change smoothly over `even` metres), so an armpit opens and a fold closes instead of shearing. The
    lattice inside keeps its lengths, too: a skin alone is hollow, and a raised shoulder would pinch. Around the upper arm's
    bone (`m`) the lattice turns with the arm as one piece, right up into the shoulder."""

    def __init__(self, S, T, N, W, m, even=0.018):
        self.S, self.T, self.even = S, S.of[T], even
        E = (-S.L).tocoo()
        keep = E.row != E.col
        self.skin = E.row[keep], E.col[keep], E.data[keep]
        inner, i, j, w = filling(S, N)
        count, n = len(S.P), len(S.P) + len(inner)
        self.i, self.j = np.concatenate([self.skin[0], i, j]), np.concatenate([self.skin[1], j, i])
        self.w = np.concatenate([self.skin[2], w, w])
        self.L = self.laplacian(self.i, self.j, self.w, n)
        self.P = np.concatenate([S.P, inner])
        self.M = np.concatenate([S.M, np.full(len(inner), CELL ** 2 / 2)])
        V = self.laplacian(np.concatenate([i, j]), np.concatenate([j, i]), np.concatenate([w, w]), n)[count:]
        inside = solver(V[:, count:] + diags(np.full(len(inner), 1e-9)))(-(V[:, :count] @ W))
        inside /= np.maximum(inside.sum(1, keepdims=True), 1e-9)
        bone = m["elbow"] - m["shoulder"]
        for side, sign in (("L", 1), ("R", -1)):
            Q = inner * [sign, 1, 1]
            t = np.clip(along(Q, m["shoulder"], m["elbow"]), 0, 0.5)[:, None]
            core = np.linalg.norm(Q - m["shoulder"] - t * bone, axis=1) < BONE
            inside[core] = np.eye(len(NAMES))[AT[f"arm.{side}"]]
        self.W = np.concatenate([W, inside])
        print(f"  {len(inner):,} points inside")

    @staticmethod
    def laplacian(i, j, w, n):
        W = coo_matrix((w, (i, j)), (n, n)).tocsr()
        return (diags(np.asarray(W.sum(1)).ravel()) - W).tocsr()

    def region(self, joints):
        """Prepares for a movement of these joints: every other one holds what it carries."""
        slack = np.array([LOOSE.get(name.split(".")[0], BOUND) if i in joints else BOUND for i, name in enumerate(NAMES)])
        self.slack = np.exp(self.W @ np.log(slack))
        self.free = (self.W[:, list(joints)].sum(1) > 0) & (self.slack > 1.3 * BOUND)
        self.K = (self.L + diags(self.M / self.slack ** 2)).tocsr()
        self.solve = solver(self.K[self.free][:, self.free])
        self.edge = self.K[self.free][:, ~self.free]
        near = self.free.copy()
        near[self.j[self.free[self.i]]] = True                  # rotations are needed one step outside, too
        self.near = np.nonzero(near)[0]
        inside = near[self.i]
        self.place = np.full(len(near), -1)
        self.place[self.near] = np.arange(len(self.near))
        self.ei, self.ej, self.ew = self.i[inside], self.j[inside], self.w[inside]
        self.both = near[self.ej]
        self.rest = self.P[self.ej] - self.P[self.ei]

    def settle(self, X, start, turns, rounds):
        """From `start`, the shape that keeps its lengths best while staying near the blended body X."""
        free, at, n = self.free, self.place, len(self.near)
        Y = np.where(free[:, None], start, X)
        i, j, w = at[self.ei], at[self.ej], self.ew
        hold = (self.M / self.slack ** 2)[:, None] * X
        for _ in range(rounds):
            d = Y[self.ej] - Y[self.ei]
            F = self.gather(i, w[:, None, None] * d[:, :, None] * self.rest[:, None, :], n)
            F += self.even ** 2 * self.gather(i[self.both], w[self.both, None, None] * turns[j[self.both]], n)
            U, _, V = np.linalg.svd(F)
            U[:, :, 2] *= np.sign(np.linalg.det(U @ V))[:, None]
            turns = U @ V
            # Every edge should be the resting edge, turned by the mean of its two ends.
            pull = np.einsum("erc,ec->er", (turns[i] + turns[np.where(self.both, j, i)]) / 2, self.rest) * w[:, None]
            b = hold.copy()
            for c in range(3):
                b[:, c] -= np.bincount(self.ei, pull[:, c], len(b))
            Y[free] = self.solve(b[free] - self.edge @ Y[~free])
        return Y, turns

    @staticmethod
    def gather(i, values, n):
        return np.stack([np.stack([np.bincount(i, values[:, r, c], n) for c in range(3)], 1) for r in range(3)], 1)

    def normals(self, X):
        T = self.T
        face = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
        out = np.stack([sum(np.bincount(T[:, k], face[:, c], len(X)) for k in range(3)) for c in range(3)], 1)
        return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)

    def turns(self, B):
        """How the surface around each vertex has turned from rest to B."""
        i, j, w = self.skin
        a, b = self.S.P[j] - self.S.P[i], B[j] - B[i]
        n = len(B)
        F = self.gather(i, w[:, None, None] * b[:, :, None] * a[:, None, :], n)
        size = np.bincount(i, w * (a * a).sum(1), n)
        F += np.einsum("v,vr,vc->vrc", size, self.normals(B), self.normals(self.S.P))
        U, _, V = np.linalg.svd(F)
        U[:, :, 2] *= np.sign(np.linalg.det(U @ V))[:, None]
        return U @ V


# Angles that get their own flesh and shade; the shader blends between neighbours. Nobody's body goes past the last one.
KEYS = {
    "trunk_flexion": [40, 80, 110],
    "neck_rotation": [45, 95],
    "shoulder_abduction": [50, 100, 150, 200],
    "shoulder_flexion": [50, 100, 150, 200],
    "shoulder_external_rotation": [50, 110],
}
REACH = 0.1               # metres a vertex can be moved: the range of one signed byte
BLENDER = "/Applications/Blender.app/Contents/MacOS/Blender"


def run(*command):
    return subprocess.run(command, check=True, capture_output=True, text=True, cwd=ROOT).stdout


def shades(V, T):
    """The occlusion of every pose, from Blender."""
    with tempfile.TemporaryDirectory() as tmp:
        source, target = os.path.join(tmp, "in.npz"), os.path.join(tmp, "out.npy")
        np.savez(source, V=V, T=T)
        run(BLENDER, "-b", "--factory-startup", "--disable-autoexec", "--python-exit-code", "1", "--python", "scripts/body/shade.py", "--", source, target)
        return np.load(target).astype(float)


def rig(figure, draft):
    path = os.path.join(ROOT, "public", "models", f"body-{figure}.glb")
    glb = Glb(path)
    at = glb.primitive["attributes"]
    P = glb.read(at["POSITION"]).astype(float)
    N = glb.read(at["NORMAL"])[:, :3].astype(float)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    T = glb.read(glb.primitive["indices"]).reshape(-1, 3).astype(np.int64)
    limb = glb.read(at["_BODY"]) / 127
    m = landmarks(P, T, limb, figure)
    spots = {k: [round(float(c), 4) for c in m[k]] for k in ("sternum", "shoulder", "elbow", "wrist", "fingers", "hip", "knee", "ankle")}
    spots["crown"] = [0, round(float(P[:, 1].max()), 4), 0]
    with open(os.path.join(ROOT, "src", "features", "body", f"joints-{figure}.json"), "w") as fh:
        json.dump({"spine": [[round(float(c), 4) for c in p] for p in spine_joints(m)], "left": spots}, fh, indent=1)
        fh.write("\n")

    S = Surface(P, T, N, limb[:, 2])
    joints, shares = pack(weights(S, limb, m, figure))
    W = np.zeros((len(P), len(NAMES)))
    np.add.at(W, (np.arange(len(P))[:, None], joints), shares / 255)
    first = np.unique(S.of, return_index=True)[1]
    flesh = Flesh(S, T, N, W[first], m)
    P0, W0 = flesh.P, flesh.W
    before = flesh.normals(S.P)
    step = 25 if draft else 10
    ways = {name: sorted({*angles, *range(step, angles[-1], step)}) for name, angles in KEYS.items()}
    poses = json.loads(run("node", "scripts/body/poses.mjs", figure, json.dumps(ways)))
    arm = [i for i, name in enumerate(NAMES) if name.endswith(".L") and name.split(".")[0] in ARM]
    parts_of = {"trunk_flexion": range(len(NAMES)), "neck_rotation": range(AT["thorax"], AT["skull"] + 1)}
    frames, bones = [S.P], []
    for name, angles in KEYS.items():
        flesh.region(parts_of.get(name, arm))
        shift, turns = np.zeros_like(P0), None
        for angle, M in zip(ways[name], poses[name]):
            M = np.array(M).reshape(len(NAMES), 3, 4)
            X, B = posed(P0, W0, M)
            if turns is None:
                turns = np.tile(np.eye(3), (len(flesh.near), 1, 1))
            else:
                turns = B[flesh.near] @ np.linalg.inv(last) @ turns
            last = B[flesh.near]
            Y, turns = flesh.settle(X, X + np.einsum("vrc,vc->vr", B, shift), turns, 12 if draft else 20)
            shift = np.einsum("vrc,vc->vr", np.linalg.inv(B), Y - X)
            if angle in angles:
                X, B = posed(P, W, M)
                frames.append(Y[:len(S.P)])
                bones.append((B, X))
    shade = np.ones((len(frames), len(S.P))) if draft else shades(np.array(frames), S.of[T])
    shade = np.stack([S.soften(s, 0.006) for s in shade])

    planes, keys, count = [], {}, 0
    signed = lambda x, reach: np.clip(np.round(x / reach * 127), -127, 127).astype(np.int8)  # noqa: E731
    for name, angles in KEYS.items():
        parts = []
        for _ in angles:
            (B, X), Y = bones[count], frames[count + 1]
            back = np.linalg.inv(B)
            shift = np.einsum("vrc,vc->vr", back, Y[S.of] - X)
            turn = flesh.turns(Y)
            normal = np.einsum("vrc,vc->vr", turn, before)
            normal = (np.einsum("vrc,vc->vr", turn[S.of], N) + (flesh.normals(Y) - normal)[S.of])
            normal = np.einsum("vrc,vc->vr", back, normal)
            normal = normal / np.linalg.norm(normal, axis=1, keepdims=True) - N
            size = np.linalg.norm(shift, axis=1)
            print(f"  {name}: moves {size.max() * 1000:.0f} mm at {P[size.argmax()].round(3)}, {(np.abs(shift) > REACH).any(1).sum()} clipped", flush=True)
            parts.append(np.concatenate([signed(shift, REACH), signed((shade[count + 1] - shade[0])[S.of, None], 1), signed(normal, 1)], 1))
            count += 1
        parts = np.stack(parts, 1)                                      # vertices, angles, 7
        moved = np.nonzero((np.abs(parts) > [1, 1, 1, 5, 4, 4, 4]).any((1, 2)))[0]
        keys[name] = {"angles": angles, "vertices": len(moved)}
        planes += [np.diff(moved, prepend=0).astype("<u2").view(np.uint8).reshape(-1, 2).T.tobytes(), parts[moved].reshape(len(moved), -1).T.tobytes()]
        print(f"  {name}: {len(moved):,} vertices, furthest {np.abs(parts[:, :, :3]).max() / 127 * REACH * 1000:.0f} mm")
    head = json.dumps({"vertices": len(P), "joints": len(NAMES), "body": os.path.getsize(path), "reach": REACH, "keys": keys}, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    raw = struct.pack("<I", len(head)) + head + joints.astype("u1").T.tobytes() + shares.astype("u1").T.tobytes() + b"".join(planes)
    out = os.path.join(ROOT, "public", "models", f"move-{figure}.bin")
    with open(out, "wb") as fh:
        fh.write(gzip.compress(raw, 9, mtime=0))
    print(f"{figure}: {len(P):,} vertices, {len(NAMES)} joints, {len(raw):,} -> {os.path.getsize(out):,} bytes")


if __name__ == "__main__":
    for name in ("female", "male"):
        rig(name, draft="--draft" in sys.argv)
