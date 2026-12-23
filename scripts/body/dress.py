"""Garments and hair as their own surfaces over the posed body, in plain numpy.

Every piece is cut from the dense body along a signed distance (negative inside), so its edge is a smooth
curve rather than a row of mesh faces, then lifted off the skin and finished with a rounded hem.
"""

import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

SKIN, FABRIC, HAIR = 0, 1, 2
CLOTH = 0.0024            # fabric thickness, metres
TUCK = 0.007              # how far the skin runs on under a hem

# Heights in metres on the posed figure: (front, side, back) for each edge.
SHORTS = {
    "female": dict(waist=(0.922, 0.946, 0.948), leg=0.708, rise=0.24, soften=180, tent=520),
    "male": dict(waist=(0.952, 0.970, 0.976), leg=0.676, rise=0.12, soften=180, tent=520),
}
# A racer-back sports top: a band, and straps given as (x, z) paths from the band over the shoulder. The back
# strap runs between the shoulder blades, so both blades stay bare.
TOP = {"female": dict(
    upper=(1.250, 1.206, 1.172), lower=(1.096, 1.098, 1.112), soften=320, tent=900,
    front=((0.086, 1.235), (0.083, 1.300), (0.077, 1.360), (0.076, 1.395)),
    back=((0.076, 1.395), (0.072, 1.366), (0.050, 1.325), (0.018, 1.275), (0.0, 1.225), (0.0, 1.160)), half_width=0.0165)}
# Hairline height above the eyes by direction round the head, degrees from straight ahead (0) to the nape (180).
HAIRLINE = {
    "female": dict(at=[0, 18, 36, 52, 64, 76, 90, 106, 122, 140, 160, 180],
                   z=[0.066, 0.065, 0.058, 0.044, 0.026, 0.004, 0.006, 0.000, -0.030, -0.052, -0.058, -0.060]),
    "male": dict(at=[0, 12, 24, 36, 47, 57, 66, 74, 82, 93, 106, 122, 140, 160, 180],
                 z=[0.070, 0.072, 0.075, 0.075, 0.068, 0.052, 0.030, 0.006, -0.014, -0.002, 0.000, -0.026, -0.042, -0.046, -0.046]),
}
HAIR_ROOT = 0.0005        # the hair starts this far under the skin, so the hairline has no edge
HAIR_LIFT = {"female": (0.0095, 0.050), "male": (0.0072, 0.050)}      # full thickness, and how far from the hairline it takes to build


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Part:
    """Triangles with per-corner UVs and per-vertex channels: limb weights, distance from the hem, lash line."""

    def __init__(self, V, T, UV, kind, limb, edge=None, lash=None):
        self.V, self.T, self.UV, self.kind, self.limb = V, T, UV, kind, limb
        self.edge = np.full(len(V), 1.0) if edge is None else edge
        self.lash = np.zeros(len(V)) if lash is None else lash

    def compact(self):
        used, inverse = np.unique(self.T, return_inverse=True)
        return Part(self.V[used], inverse.reshape(-1, 3), self.UV, self.kind, self.limb[used], self.edge[used], self.lash[used])

    def faces(self, keep):
        return Part(self.V, self.T[keep], self.UV[keep], self.kind, self.limb, self.edge, self.lash)


def triangles(F, UV):
    return np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]), np.concatenate([UV[:, [0, 1, 2]], UV[:, [0, 2, 3]]])


def normals(V, T):
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    out = np.zeros_like(V)
    for k in range(3):
        for c in range(3):
            out[:, c] += np.bincount(T[:, k], n[:, c], len(V))
    return out / np.maximum(np.linalg.norm(out, axis=1), 1e-20)[:, None]


def edges_of(T):
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1)
    return np.unique(e, axis=0)


def smooth(X, E, steps, weight=None, rate=0.6):
    a, b, n = E[:, 0], E[:, 1], len(X)
    count = np.maximum(np.bincount(a, minlength=n) + np.bincount(b, minlength=n), 1)
    w = rate if weight is None else (rate * weight)[:, None]
    for _ in range(steps):
        mean = np.stack([np.bincount(a, X[b, k], n) + np.bincount(b, X[a, k], n) for k in range(X.shape[1])], 1) / count[:, None]
        X = X + w * (mean - X)
    return X


def cut(part, sdf):
    """The part of `part` where `sdf` <= 0, split exactly along the zero line."""
    s = np.where(np.abs(sdf) < 2e-6, -2e-6, sdf)
    inside = s[part.T] < 0
    count = inside.sum(1)
    whole = part.T[count == 3], part.UV[count == 3]
    new_v, new_t, new_uv, seen = [], [], [], {}
    base = len(part.V)

    def crossing(i, j):
        key = (i, j) if i < j else (j, i)
        if key not in seen:
            t = s[key[0]] / (s[key[0]] - s[key[1]])
            seen[key] = base + len(new_v)
            new_v.append((key[0], key[1], t))
        return seen[key], s[i] / (s[i] - s[j])

    for f in np.nonzero((count > 0) & (count < 3))[0]:
        t, uv, ins = part.T[f], part.UV[f], inside[f]
        poly, puv = [], []
        for k in range(3):
            i, j = int(t[k]), int(t[(k + 1) % 3])
            if ins[k]:
                poly.append(i)
                puv.append(uv[k])
            if ins[k] != ins[(k + 1) % 3]:
                v, w = crossing(i, j)
                poly.append(v)
                puv.append(uv[k] + w * (uv[(k + 1) % 3] - uv[k]))
        for k in range(1, len(poly) - 1):
            new_t.append((poly[0], poly[k], poly[k + 1]))
            new_uv.append((puv[0], puv[k], puv[k + 1]))
    if new_v:
        a, b, t = (np.array(x) for x in zip(*new_v))
        a, b = a.astype(int), b.astype(int)
        mix = lambda X: np.concatenate([X, X[a] + t.reshape((-1,) + (1,) * (X.ndim - 1)) * (X[b] - X[a])])  # noqa: E731
    else:
        mix = lambda X: X  # noqa: E731
    T = np.concatenate([whole[0], np.array(new_t, int).reshape(-1, 3)])
    UV = np.concatenate([whole[1], np.array(new_uv, float).reshape(-1, 3, 2)])
    return Part(mix(part.V), T, UV, part.kind, mix(part.limb), lash=mix(part.lash)).compact()


def boundary(part):
    """Directed boundary edges (interior on the left) and where their two ends lie in the atlas."""
    pair = np.array([[0, 1], [1, 2], [2, 0]])
    d, uv = part.T[:, pair].reshape(-1, 2), part.UV[:, pair].reshape(-1, 2, 2)
    _, inv, count = np.unique(np.sort(d, axis=1), axis=0, return_inverse=True, return_counts=True)
    alone = count[inv.ravel()] == 1
    return d[alone], uv[alone]


def largest(part):
    """Keeps the largest connected piece."""
    parent = np.arange(len(part.V))
    E = edges_of(part.T)
    while True:            # label propagation by pointer jumping
        low = np.minimum(parent[E[:, 0]], parent[E[:, 1]])
        nxt = parent.copy()
        np.minimum.at(nxt, E[:, 0], low)
        np.minimum.at(nxt, E[:, 1], low)
        nxt = nxt[nxt]
        if (nxt == parent).all():
            break
        parent = nxt
    root = parent[part.T[:, 0]]
    return part.faces(root == np.bincount(root).argmax()).compact()


def add_hem(part, N, thickness, rings=5):
    """A rounded (bullnose) edge from the outer surface back down to the skin."""
    B, uv = boundary(part)
    a, b = B[:, 0], B[:, 1]
    along = part.V[b] - part.V[a]
    along /= np.maximum(np.linalg.norm(along, axis=1), 1e-12)[:, None]
    out = np.zeros_like(part.V)
    for ends in (a, b):
        d = np.cross(along, N[ends])
        for c in range(3):
            out[:, c] += np.bincount(ends, d[:, c], len(out))
    rim = np.unique(B)
    out = out[rim] / np.maximum(np.linalg.norm(out[rim], axis=1), 1e-12)[:, None]
    local = np.full(len(part.V), -1)
    local[rim] = np.arange(len(rim))
    r = thickness / 2
    V, n0 = [part.V], len(part.V)
    ids = [rim]
    for k in range(1, rings + 1):
        ang = np.pi * k / rings
        V.append(part.V[rim] + N[rim] * (np.cos(ang) * r - r) + out * (np.sin(ang) * r))
        ids.append(n0 + (k - 1) * len(rim) + np.arange(len(rim)))
    T, UV = [part.T], [part.UV]             # the hem samples the texture along the edge it closes
    ua, ub = uv[:, 0], uv[:, 1]
    la, lb = local[a], local[b]
    for k in range(rings):
        lo, hi = ids[k], ids[k + 1]
        T += [np.stack([lo[lb], lo[la], hi[la]], 1), np.stack([lo[lb], hi[la], hi[lb]], 1)]
        UV += [np.stack([ub, ua, ua], 1), np.stack([ub, ua, ub], 1)]
    again = lambda X: np.concatenate([X] + [X[rim]] * rings)  # noqa: E731
    return Part(np.concatenate(V), np.concatenate(T), np.concatenate(UV), part.kind, again(part.limb), again(part.edge), again(part.lash))


def ring_height(V, heights, half_width):
    """Edge height round the trunk: smooth across the front and the back, meeting at the sides."""
    front, side, back = heights
    t = np.clip(np.abs(V[:, 0]) / half_width, 0, 1.1) ** 2
    behind = smoothstep(-0.07, 0.05, V[:, 1])
    middle = front + (back - front) * behind
    return middle + (side - middle) * t


def from_hem(part):
    """Stores each vertex's distance from the piece's own outline in `edge`."""
    part.edge = distance_to(part.V[np.unique(boundary(part)[0])], part.V, 0.06)
    return part


def garment(skin, sdf, cut_of):
    """Taut cloth: a membrane that rests on the (softened) body and bridges its hollows, with a hem all round."""
    g = from_hem(largest(cut(skin, sdf)))
    E = edges_of(g.T)
    body = smooth(g.V, E, cut_of["soften"], smoothstep(0.004, 0.03, g.edge))       # no skin detail prints through
    N = smooth(normals(body, g.T), E, 6)
    N /= np.linalg.norm(N, axis=1)[:, None]
    P = body + N * CLOTH
    free = smoothstep(0.0, 0.02, g.edge)
    for _ in range(cut_of["tent"] // 5):
        P = smooth(P, E, 5, free)
        short = CLOTH - ((P - body) * N).sum(1)
        P = P + N * np.clip(short, 0, None)[:, None]
    g.V, g.kind = smooth(P, E, 12, free), FABRIC
    from_hem(g)                 # the cloth has slid over the body since it was cut
    return add_hem(g, normals(g.V, g.T), CLOTH)


def shorts_sdf(V, limb, marks, figure):
    c = SHORTS[figure]
    waist = V[:, 2] - ring_height(V, c["waist"], 0.16)
    x_mid = marks["hip"][0] * 0.55 + marks["knee"][0] * 0.45
    leg = c["leg"] + c["rise"] * np.clip(np.abs(V[:, 0]) - x_mid, -0.2, 0.2) - V[:, 2]
    arm = (limb[:, 0] + limb[:, 1] - 0.4) * 0.2
    return np.maximum.reduce([waist, leg, arm])


def path_distance(x, z, path):
    """Distance in the frontal plane to a polyline of (x, z) points."""
    out = np.full(len(x), np.inf)
    for (ax, az), (bx, bz) in zip(path, path[1:]):
        dx, dz = bx - ax, bz - az
        t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
        out = np.minimum(out, np.hypot(x - ax - t * dx, z - az - t * dz))
    return out


def smooth_union(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def top_sdf(V, limb, marks, figure):
    c = TOP[figure]
    x, z = np.abs(V[:, 0]), V[:, 2]
    band = np.maximum(z - ring_height(V, c["upper"], 0.13), ring_height(V, c["lower"], 0.13) - z)
    behind = smoothstep(-0.02, 0.03, V[:, 1])
    strap = path_distance(x, z, c["front"]) * (1 - behind) + path_distance(x, z, c["back"]) * behind - c["half_width"]
    arm = (limb[:, 0] + limb[:, 1] - 0.45) * 0.2
    return np.maximum(smooth_union(strap, band, 0.045), arm)


# ------------------------------------------------------------------ hair


def lattice(rng, n, m):
    return rng.random((n, m)) * 2 - 1


def value_noise(table, u, v):
    """Smooth 2D value noise, periodic in u."""
    n, m = table.shape
    iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - iu, v - iv
    fu, fv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
    at = lambda i, j: table[i % n, j % m]  # noqa: E731
    return (at(iu, iv) * (1 - fu) + at(iu + 1, iv) * fu) * (1 - fv) + (at(iu, iv + 1) * (1 - fu) + at(iu + 1, iv + 1) * fu) * fv


class Flow:
    """Hair direction: strands run along great circles from a pole (her bun, his crown). Heights are in metres."""

    def __init__(self, figure, marks):
        eye = marks["eye"]
        self.figure = figure
        self.centre = np.array([0.0, -0.045, eye[2] + 0.02])
        if figure == "female":
            pole = np.array([0.0, 0.060, eye[2] - 0.016])
            # Strands round the head, wander length, depth. Only `layers` is in the mesh, so the outline of the head stays round.
            self.layers = [(40, 0.10, 0.0004), (104, 0.07, 0.0002)]
            self.fine = [(230, 0.05, 0.00020), (420, 0.04, 0.00010), (40, 0.10, 0.0008), (104, 0.07, 0.0005)]
            self.wisps = (0.020, 0.012)       # length of the uneven strands at the hairline
        else:
            pole = np.array([0.012, 0.030, eye[2] + 0.085])
            self.layers = [(38, 0.030, 0.0002), (84, 0.020, 0.0002)]
            self.fine = [(170, 0.014, 0.00030), (320, 0.010, 0.00018), (38, 0.030, 0.0004), (84, 0.020, 0.0003)]
            self.wisps = (0.006, 0.004)
        d = pole - self.centre
        self.pole = d / np.linalg.norm(d)
        self.a = np.cross(self.pole, [1.0, 0, 0])
        self.a /= np.linalg.norm(self.a)
        self.b = np.cross(self.pole, self.a)
        rng = np.random.default_rng(7)
        self.tables = {n: lattice(rng, n, 64) for n, *_ in self.layers + self.fine}
        self.warp = lattice(rng, 9, 16)

    def polar(self, P):
        """Angle from the pole, position round it (in turns) and distance travelled along the strand."""
        d = P - self.centre
        r = np.linalg.norm(d, axis=1)
        d = d / r[:, None]
        theta = np.arccos(np.clip(d @ self.pole, -1, 1))
        psi = np.arctan2(d @ self.b, d @ self.a) / (2 * np.pi) + 1.0
        along = theta * r
        return theta, psi + 0.008 * value_noise(self.warp, psi * 9, along / 0.05), along

    def height(self, P, fine):
        theta, psi, along = self.polar(P)
        near = smoothstep(0.10, 0.55, theta)
        far = 1 - 0.5 * smoothstep(2.3, 3.0, theta)              # strands crowd again at the far pole, on the forehead
        h = np.zeros(len(P))
        for n, length, depth in (self.fine if fine else self.layers):
            h += depth * value_noise(self.tables[n], psi * n, along / length)
        return h * near * far

    def streaks(self, P):
        """-1..1 along the strands: thins the hair out unevenly at the hairline."""
        _, psi, along = self.polar(P)
        return sum(0.6 * value_noise(self.tables[n], psi * n, along / length) for (n, *_), length in zip(self.fine, self.wisps))

    def fringe(self, P):
        """Small irregularity of the hairline, so it is never a compass-drawn curve."""
        _, psi, along = self.polar(P)
        return 0.0011 * value_noise(self.tables[self.layers[1][0]], psi * self.layers[1][0], along / 0.03)


def hairline_sdf(V, marks, figure, ear, flow):
    h = HAIRLINE[figure]
    eye = marks["eye"]
    az = np.degrees(np.arctan2(np.abs(V[:, 0]), -(V[:, 1] + 0.045)))
    at, z = np.array(h["at"], float), np.array(h["z"], float)
    fine = np.linspace(0, 180, 361)
    line = np.interp(fine, at, z)
    k = np.exp(-0.5 * (np.arange(-16, 17) / 7.0) ** 2)
    line = np.convolve(np.pad(line, 16, mode="reflect"), k / k.sum(), "valid")
    slope = np.gradient(line, np.radians(fine)) / 0.085
    s = np.interp(az, fine, line)
    sdf = (eye[2] + s - V[:, 2]) / np.sqrt(1 + np.interp(az, fine, slope) ** 2)
    sdf = sdf + flow.fringe(V)
    return np.maximum(sdf, 0.0025 - ear)


def hair_cap(skin, marks, figure, ear, flow):
    """Hair combed over the skull: rises out of the skin at the hairline, with grooves that follow the strands."""
    h = from_hem(largest(cut(skin, hairline_sdf(skin.V, marks, figure, ear, flow))))
    E = edges_of(h.T)
    base = smooth(h.V, E, 30, smoothstep(0.004, 0.03, h.edge))
    N = smooth(normals(base, h.T), E, 10)
    N /= np.linalg.norm(N, axis=1)[:, None]
    full, build = HAIR_LIFT[figure]
    t = np.clip(h.edge / build, 0, 1)
    lift = -HAIR_ROOT + (full + HAIR_ROOT) * np.sin(t * np.pi / 2) * smoothstep(0, 0.32, t)       # leaves the skin without a step
    if figure == "male":        # tapered sides and nape
        up = (base[:, 2] - marks["eye"][2]) / 0.1
        lift = np.minimum(lift, lift * (0.22 + 0.78 * smoothstep(0.25, 1.05, up)))
    groove = flow.height(base, False) * smoothstep(0.002, 0.016, h.edge)
    h.V, h.kind = base + N * (lift + groove)[:, None], HAIR
    return h


BUN = dict(radius=0.035, depth=0.032, turns=1.15, lobes=3)


def bun(marks, head_back, uv_place):
    """A low twisted bun: an oblate dome whose lobes and strands spiral into its centre."""
    rows, cols = 150, 420
    th = np.linspace(0.0, np.radians(150), rows)[1:]
    ph = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    TH, PH = np.meshgrid(th, ph, indexing="ij")
    swirl = PH + BUN["turns"] * 2 * np.pi * (1 - np.exp(-TH / 0.9))
    lobe = np.abs(np.sin(BUN["lobes"] * swirl / 2)) ** 0.75
    rng = np.random.default_rng(11)
    strand = sum(d * value_noise(lattice(rng, n, 32), (swirl / (2 * np.pi) + 4) * n, TH / 0.7) for n, d in ((26, 0.0010), (64, 0.0006)))
    open_ = smoothstep(0.05, 0.5, TH)
    rho = BUN["radius"] * (0.93 + 0.13 * lobe * open_) + strand * open_
    axis = np.array([0.0, np.cos(np.radians(8)), -np.sin(np.radians(8))])
    u, w = np.array([1.0, 0, 0]), np.cross(axis, [1.0, 0, 0])
    centre = np.array([0.0, head_back + 0.006, marks["eye"][2] - 0.016])
    P = centre + rho[..., None] * (np.sin(TH)[..., None] * (np.cos(PH)[..., None] * u + np.sin(PH)[..., None] * w)
                                   + (np.cos(TH) * BUN["depth"] / BUN["radius"])[..., None] * axis)
    tip = P[0].mean(0)
    V = np.vstack([P.reshape(-1, 3), tip])
    R = (TH / th[-1]) * 0.5
    uv = np.stack([R * np.cos(PH), R * np.sin(PH)], -1).reshape(-1, 2)
    uv = np.vstack([uv, [0, 0]]) @ uv_place[0].T + uv_place[1]
    i = np.arange((rows - 2) * cols).reshape(rows - 2, cols)
    j = np.roll(i, -1, 1)
    q = np.stack([i, j, j + cols, i + cols], -1).reshape(-1, 4)
    first = np.arange(cols)
    T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]], np.stack([np.full(cols, len(V) - 1), np.roll(first, -1), first], 1)])
    n = normals(V, T)
    if ((V - centre) * n).sum() < 0:
        T = T[:, ::-1]
    return Part(V, T, uv[T], HAIR, np.zeros((len(V), 4)))


def distance_to(points, V, limit):
    """Distance from each vertex of V to the nearest of `points`, up to `limit`."""
    tree = KDTree(len(points))
    for i, p in enumerate(points):
        tree.insert(p, i)
    tree.balance()
    out = np.full(len(V), limit)
    lo, hi = points.min(0) - limit, points.max(0) + limit
    for i in np.nonzero(((V > lo) & (V < hi)).all(1))[0]:
        out[i] = min(limit, tree.find(Vector(V[i]))[2])
    return out


def ear_islands(fig):
    """UV islands of the two ears: compact islands on the side of the head."""
    V, F, island, eye = fig["V"], fig["F"], fig["island"], fig["marks"]["eye"]
    out = []
    for i in np.unique(island):
        q = V[np.unique(F[island == i])]
        if q[:, 2].min() > eye[2] - 0.07 and np.abs(q[:, 0]).min() > 0.05:
            out.append(i)
    assert len(out) == 2, out
    return out


def dress(fig, figure):
    """Returns the parts: skin (trimmed under the pieces), garments, hair."""
    T, UV = triangles(fig["F"], fig["UV"])
    skin = Part(fig["V"], T, UV, SKIN, fig["limb"], lash=fig["lash"]).compact()
    ears = np.isin(fig["island"], ear_islands(fig))
    ear = distance_to(fig["V"][np.unique(fig["F"][ears])], skin.V, 0.05)
    marks = fig["marks"]
    head = skin.V[skin.V[:, 2] > marks["eye"][2] - 0.08]
    flow = Flow(figure, marks)
    E = edges_of(skin.T)
    outline = lambda sdf: smooth(sdf[:, None], E, 60)[:, 0]  # noqa: E731   rounds corners and evens out every hem
    sdfs = [outline(shorts_sdf(skin.V, skin.limb, marks, figure))]
    parts = [garment(skin, sdfs[0], SHORTS[figure])]
    if figure in TOP:
        sdfs.append(outline(top_sdf(skin.V, skin.limb, marks, figure)))
        parts.append(garment(skin, sdfs[1], TOP[figure]))
    sdfs.append(hairline_sdf(skin.V, marks, figure, ear, flow))
    parts.append(hair_cap(skin, marks, figure, ear, flow))
    if figure == "female":
        back = head[(np.abs(head[:, 0]) < 0.01) & (np.abs(head[:, 2] - marks["eye"][2] + 0.016) < 0.004), 1].max()
        parts.append(bun(marks, back, fig["bun_uv"]))
    hidden = np.min(sdfs, axis=0)          # skin well inside any piece is never seen
    trimmed = cut(skin, -(hidden + TUCK))
    ear = distance_to(fig["V"][np.unique(fig["F"][ears])], trimmed.V, 0.05)
    trimmed.edge = np.clip(-hairline_sdf(trimmed.V, marks, figure, ear, flow), -1, 1)      # positive under the hair
    return [trimmed, *parts], flow
