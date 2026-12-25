"""The posed, closed-eyed body: Blender Studio's CC0 realistic base mesh as dense numpy arrays.

Blender axes throughout: +Z up, figure faces -Y, anatomical left is +X, metres, feet on z = 0.
The source .blend is untrusted data: Blender must be started with --disable-autoexec.
"""

import math

import bpy
import numpy as np

# Joint guesses on the figure's left (metres); each is refined to the centre of the limb's cross-section.
JOINTS = {
    "female": dict(shoulder=(0.150, 0.0, 1.300), elbow=(0.255, 0.01, 1.090), wrist=(0.352, -0.03, 0.845), knuckle=(0.385, -0.05, 0.765),
                   hip=(0.085, 0.0, 0.850), knee=(0.113, 0.0, 0.452), ankle=(0.139, 0.02, 0.085), chest=1.20, waist=1.0, neck=1.395),
    "male": dict(shoulder=(0.185, 0.0, 1.325), elbow=(0.308, 0.01, 1.090), wrist=(0.383, -0.03, 0.868), knuckle=(0.415, -0.05, 0.785),
                 hip=(0.092, 0.0, 0.865), knee=(0.146, 0.0, 0.440), ankle=(0.189, 0.02, 0.085), chest=1.22, waist=1.0, neck=1.43),
}
# Pose: angles from vertical, degrees (upper arm, forearm, thigh, shin). Hands clear the thighs, legs slightly apart.
POSE = {
    "female": dict(arm=13.5, forearm=15.5, hand=8.0, thigh=2.6, shin=2.0),
    "male": dict(arm=15.0, forearm=13.5, hand=7.0, thigh=4.2, shin=3.2),
}
# The vertex at each left fingertip and how many rings of vertices lie between it and the web (ids and rings are the same in both figures).
FINGERS = {"thumb": (9923, 9), "index": (9659, 12), "middle": (9647, 11), "ring": (9641, 11), "little": (9632, 10)}
# A hand that hangs loose: how far each finger bone bends from the line of the hand towards the palm, and leans to the thumb's side (degrees).
CURL = {"index": (9, 27, 37, 1), "middle": (12, 32, 43, 0), "ring": (16, 38, 50, -1), "little": (20, 43, 55, -3)}
THUMB = [(0.80, 0.48, 0.32), (0.96, 0.12, 0.22), (0.98, -0.02, 0.18)]     # its bones: along the hand, to the thumb's side, to the palm
# The loop of base vertices just inside the visible lid margin of the left eye (ids are the same in both figures).
# Every face touching it, and the eye socket it cuts off, is removed; the rims left behind are closed.
LID_LOOP = [7941, 6715, 6708, 7287, 6712, 6709, 6710, 6711, 7627, 6713, 7902, 6707, 7892, 6706, 7291, 6705, 6704, 7289, 6686, 6687]
LID_MEET = 0.10           # closed-lid line, as a fraction from the lower margin up to the upper one
LID_RADIUS = 0.0125       # lids rest on a dome this far from the eye centre
LID_PIVOT = 0.008
LID_SMOOTH = {"female": (70, 0.0), "male": (320, 0.016)}       # passes, and metres round the eye: his sculpt has deep folds past the lids
LIPS = (0.0205, 1.4672)   # her mouth on the posed figure: half its width, and the height where the lips meet
RELIEF = {"female": (1.0, 0.15), "male": (1.1, 0.45)}      # how much the sculpted muscles are raised at the back and the front, 0 = as sculpted


def rot(axis, deg):
    a = np.asarray(axis, float)
    a = a / np.linalg.norm(a)
    t = math.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K


def rot_between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    c = np.cross(a, b)
    s = np.linalg.norm(c)
    return np.eye(3) if s < 1e-9 else rot(c, math.degrees(math.atan2(s, a @ b)))


def coords(me):
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", v)
    return v.reshape(-1, 3)


def cross_section(co, p, axis, radius=0.11, slab=0.012):
    """Centre of the limb's cross-section near `p`, perpendicular to `axis`."""
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    for _ in range(4):
        d = co - p
        along = d @ axis
        near = (np.abs(along) < slab) & (np.linalg.norm(d - along[:, None] * axis, axis=1) < radius)
        q = co[near]
        mid = (q.min(0) + q.max(0)) / 2
        p = mid - ((mid - p) @ axis) * axis
    return p


def joints(co, figure):
    g = {k: (np.array(v) if isinstance(v, tuple) else v) for k, v in JOINTS[figure].items()}
    arm = g["wrist"] - g["shoulder"]
    leg = g["ankle"] - g["hip"]
    sym = np.concatenate([co, co * [-1, 1, 1]])   # both halves: one set of mirrored joints
    out = dict(g)
    out["elbow"] = cross_section(sym, g["elbow"], arm, 0.07)
    out["wrist"] = cross_section(sym, g["wrist"], arm, 0.05, 0.008)
    out["knuckle"] = cross_section(sym, g["knuckle"], arm, 0.06, 0.008)
    out["knee"] = cross_section(sym[sym[:, 0] > 0.01], g["knee"], leg, 0.09)
    out["ankle"] = cross_section(sym[sym[:, 0] > 0.01], g["ankle"], leg, 0.055, 0.008)
    out["shoulder"][1] = cross_section(sym, g["shoulder"] + [0.03, 0, -0.05], arm, 0.09)[1]
    out["hip"][1] = 0.6 * co[(np.abs(co[:, 2] - g["hip"][2]) < 0.01)][:, 1].mean()
    return out


def finger_bones(co, edges, wrist, tips):
    """The left hand's finger bones along the middle of each finger, as (name, head, tail, parent), and each vertex's share of
    them; the rest of a vertex stays with the hand."""
    beside = [[] for _ in co]
    for a, b in edges:
        beside[a].append(b)
        beside[b].append(a)
    bones, lines, along, own = [], [], [], []
    for (finger, (_, rings)), tip in zip(FINGERS.items(), tips):
        seen, ring, line, levels = {tip}, {tip}, [co[tip]], [[tip]]
        for _ in range(rings):
            ring = {n for v in ring for n in beside[v]} - seen
            seen |= ring
            line.append(co[list(ring)].mean(0))
            levels.append(list(ring))
        root = line[-1] + (0.7 if finger == "thumb" else 0.25) * (wrist - line[-1])      # the joint lies inside the palm
        line = np.array([root, *line[::-1]])
        way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        first = way[1] / way[-1]
        cuts = np.array([0, first, first + 0.54 * (1 - first), 1] if finger == "thumb" else [0, 0.47, 0.75, 1]) * way[-1]
        at = [np.array([np.interp(c, way, line[:, k]) for k in range(3)]) for c in cuts]
        bones += [(f"{finger}{i + 1}", at[i], at[i + 1], f"{finger}{i}" if i else "hand") for i in range(3)]
        # Every vertex: how far along the finger it lies and how far beside it; on the finger its ring tells.
        axis = (line[1] - root) / way[1]
        run = (co - root) @ axis
        lines.append(np.linalg.norm(co - root - np.clip(run, 0, way[1])[:, None] * axis, axis=1))
        for level, vertices in zip(way[::-1], levels):
            run[vertices] = level
        along.append((run, cuts))
        own.append(np.isin(np.arange(len(co)), list(seen)))
    ease = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))  # noqa: E731
    own, near = np.array(own), np.exp(-np.array(lines) / 0.0035)
    near[0] *= 0.4                                             # the web belongs to the finger before the thumb
    belongs = np.where(own.any(0), own, near / np.maximum(near.sum(0), 1e-12))
    shares = []
    for finger, (run, cuts), part, line in zip(FINGERS, along, belongs, lines):
        part = part * ease(-0.012, 0.016, run) * np.where(part == 1, 1, 1 - ease(0.016, 0.034, line))
        second, third = (ease(c - 0.007, c + 0.007, run) for c in cuts[1:3])
        shares += [part * (1 - second), part * second * (1 - third), part * second * third]
    return bones, np.stack(shares, 1)


def add_fingers(W, bones, base, edges, wrist):
    """Hands the fingers' share of each hand's weight to bones of their own."""
    names, bones = [b[0] for b in bones], list(bones)
    for s, m in (("L", 1.0), ("R", -1.0)):
        flip = np.array([m, 1, 1])
        tips = [int(np.linalg.norm(base * flip - base[tip], axis=1).argmin()) for tip, _ in FINGERS.values()]
        found, share = finger_bones(base * flip, edges, wrist, tips)
        hand = W[:, names.index(f"hand.{s}")].copy()
        W = np.column_stack([W, share * hand[:, None]])
        W[:, names.index(f"hand.{s}")] = hand * (1 - share.sum(1))
        bones += [(f"{n}.{s}", h * flip, t * flip, f"{p}.{s}") for n, h, t, p in found]
    return W, bones


def skeleton(j):
    """(name, head, tail, parent) for the left side and the spine; mirrored by the caller."""
    mid = lambda z, y=0.02: np.array([0.0, y, z])  # noqa: E731
    spine = [("pelvis", mid(j["hip"][2] - 0.02), mid(j["waist"]), None), ("abdomen", mid(j["waist"]), mid(j["chest"]), "pelvis"),
             ("thorax", mid(j["chest"]), mid(j["neck"]), "abdomen"), ("neck", mid(j["neck"]), mid(j["neck"] + 0.09, 0.01), "thorax"),
             ("skull", mid(j["neck"] + 0.09, 0.01), mid(j["neck"] + 0.24, 0.0), "neck")]
    side = [("clavicle", np.array([0.02, 0.0, j["neck"] - 0.02]), j["shoulder"], "thorax"),
            ("arm", j["shoulder"], j["elbow"], "clavicle"), ("forearm", j["elbow"], j["wrist"], "arm"),
            ("hand", j["wrist"], j["knuckle"] + (j["knuckle"] - j["wrist"]), "forearm"),
            ("thigh", j["hip"], j["knee"], "pelvis"), ("shin", j["knee"], j["ankle"], "thigh"),
            ("foot", j["ankle"], j["ankle"] + [0.02, -0.12, -0.05], "shin")]
    out = list(spine)
    paired = {n for n, *_ in side}
    for s, m in (("L", 1.0), ("R", -1.0)):
        out += [(f"{n}.{s}", np.asarray(h) * [m, 1, 1], np.asarray(t) * [m, 1, 1], f"{p}.{s}" if p in paired else p) for n, h, t, p in side]
    return out


def heat_weights(co, faces, bones):
    """Bone-heat weights on the base mesh, from a temporary armature."""
    me = bpy.data.meshes.new("heat")
    me.from_pydata(co.tolist(), [], faces)
    ob = bpy.data.objects.new("heat", me)
    arm = bpy.data.objects.new("rig", bpy.data.armatures.new("rig"))
    sc = bpy.context.scene
    for o in (ob, arm):
        sc.collection.objects.link(o)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for name, head, tail, parent in bones:
        b = arm.data.edit_bones.new(name)
        b.head, b.tail = head, tail
        if parent:
            b.parent = arm.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in sc.objects:
        o.select_set(o in (ob, arm))
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    W = np.zeros((len(co), len(bones)))
    index = {g.index: [b[0] for b in bones].index(g.name) for g in ob.vertex_groups}
    for v in me.vertices:
        for g in v.groups:
            W[v.index, index[g.group]] = g.weight
    assert (W.sum(1) > 0.01).all(), "bone heat left vertices without weights"
    for o in (ob, arm):
        bpy.data.objects.remove(o)
    return W / W.sum(1, keepdims=True)


def edge_pairs(faces):
    e = np.concatenate([np.stack([faces[:, k], faces[:, (k + 1) % faces.shape[1]]], 1) for k in range(faces.shape[1])])
    e.sort(axis=1)
    return np.unique(e, axis=0)


def boundary_edges(faces):
    n = faces.shape[1]
    e = np.sort(np.concatenate([np.stack([faces[:, k], faces[:, (k + 1) % n]], 1) for k in range(n)]), axis=1)
    e, count = np.unique(e, axis=0, return_counts=True)
    return e[count == 1]


def neighbour_mean(values, edges, n):
    """Mean of each vertex's edge neighbours."""
    a, b = edges[:, 0], edges[:, 1]
    count = np.bincount(a, minlength=n) + np.bincount(b, minlength=n)
    cols = [np.bincount(a, values[b, k], n) + np.bincount(b, values[a, k], n) for k in range(values.shape[1])]
    return np.stack(cols, 1) / np.maximum(count, 1)[:, None]


def pose(V, W, bones, j, figure):
    """Linear blend skinning down to the job pose; rotations are small, so shoulders and armpits stay clean."""
    P = POSE[figure]
    names = [b[0] for b in bones]
    heads = {b[0]: b[1] for b in bones}
    G = {None: (np.eye(3), np.zeros(3))}

    def place(name, parent, pivot, R):
        Rp, tp = G[parent]
        G[name] = (R @ Rp, Rp @ pivot + tp - (R @ Rp) @ pivot)

    def toward(side, deg, vec):
        """Rotation in the frontal plane that brings `vec` to `deg` from vertical, keeping its fore-aft lean."""
        flat = np.array([vec[0], 0, vec[2]])
        a = math.radians(deg)
        return rot_between(flat, np.array([side * math.sin(a), 0, -math.cos(a)]))

    def loose(finger, joint, side, along):
        """Where a finger bone points in a hand that hangs loose; `along` is the line of the hand."""
        lean = G[f"hand.{side}"][0] @ (heads[f"index1.{side}"] - heads[f"little1.{side}"])
        lean -= (lean @ along) * along
        lean /= np.linalg.norm(lean)
        palm = np.cross(along, lean) * (1 if side == "L" else -1)
        if finger == "thumb":
            a, l, p = THUMB[joint]
        else:
            bend, aside = np.radians(CURL[finger][joint]), np.radians(CURL[finger][3])
            a, l, p = np.cos(bend) * np.cos(aside), np.cos(bend) * np.sin(aside), np.sin(bend)
        return a * along + l * lean + p * palm

    along = None
    for name, head, tail, parent in bones:
        Rp, tp = G[parent]
        cur = Rp @ (tail - head)
        side = 1.0 if name.endswith(".L") else -1.0
        kind = name.split(".")[0]
        R = np.eye(3)
        if kind[:-1] in FINGERS:
            R = rot_between(cur, loose(kind[:-1], int(kind[-1]) - 1, name[-1], along))
        if kind in ("arm", "forearm", "hand", "thigh", "shin"):
            R = toward(side, P[kind], cur)
        elif kind == "foot":
            R = Rp.T       # soles stay flat on the floor
        place(name, parent, np.asarray(head, float), R)
        if kind == "hand":
            along = R @ cur / np.linalg.norm(cur)
    out = np.zeros_like(V)
    for i, n in enumerate(names):
        w = W[:, i:i + 1]
        if w.max() > 0:
            R, t = G[n]
            out += w * (V @ R.T + t)
    posed = {k: G[f"{b}.L"][0] @ j[k] + G[f"{b}.L"][1] for k, b in
             dict(shoulder="clavicle", elbow="forearm", wrist="hand", knuckle="hand", hip="thigh", knee="shin", ankle="foot").items()}
    posed.update(chest=j["chest"], waist=j["waist"], neck=j["neck"])
    return out, posed


def eye_sockets(base, faces):
    """Base faces behind the lid margins of both eyes: the ring around LID_LOOP plus the socket it cuts off."""
    loop = set(LID_LOOP)
    for i in LID_LOOP:
        loop.add(int(np.argmin(np.linalg.norm(base - base[i] * [-1, 1, 1], axis=1))))
    assert len(loop) == 2 * len(LID_LOOP)
    removed = np.array([any(v in loop for v in f) for f in faces])
    parent = np.arange(len(base))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for f, gone in zip(faces, removed):
        if not gone:
            for v in f[1:]:
                parent[find(v)] = find(f[0])
    root = np.array([find(f[0]) for f in faces])
    body = np.bincount(root[~removed]).argmax()
    return removed | (root != body)


def close_lids(V, E_rim, centre):
    """Lowers the upper lid (and lifts the lower one a little) until the margins meet, over a smooth dome."""
    near = np.linalg.norm(V - centre, axis=1) < 0.036
    side = np.sign(centre[0])
    pivot = centre + [0, LID_PIVOT, 0]     # behind the eye centre, so the temple side never passes the pole
    P = (V[near] - pivot) * [side, 1, 1]
    x, phi, rho = P[:, 0], np.arctan2(P[:, 2], -P[:, 1]), np.hypot(P[:, 1], P[:, 2])
    rim = np.unique(E_rim)
    rim = (V[rim[np.linalg.norm(V[rim] - centre, axis=1) < 0.03]] - pivot) * [side, 1, 1]
    q = np.stack([rim[:, 0], np.arctan2(rim[:, 2], -rim[:, 1]), np.hypot(rim[:, 1], rim[:, 2])], 1)
    inner, outer = q[q[:, 0].argmin()], q[q[:, 0].argmax()]
    chord = inner[1] + (q[:, 0] - inner[0]) / (outer[0] - inner[0]) * (outer[1] - inner[1])

    def margin(points):
        points = points[np.argsort(points[:, 0])]
        return np.interp(x, points[:, 0], points[:, 1]), np.interp(x, points[:, 0], points[:, 2])

    pu, ru = margin(np.vstack([q[q[:, 1] > chord], inner, outer]))
    pl, rl = margin(np.vstack([q[q[:, 1] < chord], inner, outer]))
    meet = pl + LID_MEET * (pu - pl)
    rmeet = np.maximum(ru, rl)
    ease = lambda t: 1 - np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))  # noqa: E731
    upper = phi >= (pu + pl) / 2
    wu = np.where(upper, ease((phi - pu) / 0.36), 0)
    wl = np.where(upper, 0, ease((pl - phi) / 0.4))
    fade = ease((np.linalg.norm(P - [0, -LID_PIVOT, 0], axis=1) - 0.019) / 0.013)   # brow, nose and cheek stay put
    phi2 = phi + fade * (wu * (meet - pu) + wl * (meet - pl))
    rho2 = rho + fade * (wu * (rmeet - ru) + wl * (rmeet - rl))
    out = np.stack([x, -np.cos(phi2) * rho2, np.sin(phi2) * rho2], 1) + [0, LID_PIVOT, 0]
    d = np.linalg.norm(out, axis=1)
    middle = ease((np.abs(x - (inner[0] + outer[0]) / 2) / ((outer[0] - inner[0]) / 2) - 0.2) / 0.8)
    lift = np.maximum(wu, wl) * fade * middle * np.clip(LID_RADIUS - d, 0, None) * (out[:, 1] < 0)
    out *= (1 + lift / np.maximum(d, 1e-6))[:, None]
    V, lid, lash = V.copy(), np.zeros(len(V)), np.zeros(len(V))
    V[near] = out * [side, 1, 1] + centre
    lid[near] = np.maximum(wu, wl) * fade
    lash[near] = np.exp(-((phi2 - meet) / 0.035) ** 2) * fade * ((x > inner[0]) & (x < outer[0]))
    return V, lid, lash


def relax(values, edges, steps):
    for _ in range(steps):
        values = 0.4 * values + 0.6 * neighbour_mean(values, edges, len(values))
    return values


def spread(values, V, E, width):
    """Smooths over the surface by about `width` metres: on a coarse grid of vertex clusters, then a little on the mesh."""
    cell = 0.006
    _, cluster = np.unique(np.floor(V / cell).astype(np.int64) @ [1, 4096, 4096 ** 2], return_inverse=True)
    count = np.bincount(cluster)
    coarse = np.stack([np.bincount(cluster, values[:, k]) for k in range(values.shape[1])], 1) / count[:, None]
    between = cluster[E]
    between = between[between[:, 0] != between[:, 1]]
    coarse = relax(coarse, between, int(np.ceil((width / cell) ** 2 / 0.3)))
    return relax(coarse[cluster], E, 20)


def vertex_normals(V, F):
    n = np.cross(V[F[:, 2]] - V[F[:, 0]], V[F[:, 3]] - V[F[:, 1]])
    out = np.stack([sum(np.bincount(F[:, k], n[:, c], len(V)) for k in range(4)) for c in range(3)], 1)
    return out / np.maximum(np.linalg.norm(out, axis=1), 1e-20)[:, None]


def deepen(V, F, E, limb, marks, figure):
    """Raises the sculpted muscle relief (forms a few centimetres wide) so blades, spine groove, trapezius and
    calves read at phone size. Strongest on the back; head, hands and feet keep their own shape, and so nearly do
    elbows and knees, whose small hollows would turn into dark pits."""
    N = vertex_normals(V, F)
    hand = (limb[:, 0] + limb[:, 1]) * np.clip((marks["wrist"][2] + 0.03 - V[:, 2]) / 0.06, 0, 1)
    form = ((V - spread(V, V, E, 0.018)) * N).sum(1, keepdims=True)
    form = np.clip(form - spread(form, V, E, 0.030), -0.006, 0.006)[:, 0]
    ramp = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)  # noqa: E731
    where = ramp(marks["eye"][2] - 0.13, marks["eye"][2] - 0.19, V[:, 2]) * ramp(0.05, 0.14, V[:, 2]) * (1 - hand)
    for joint, width in (("elbow", 0.060), ("knee", 0.075)):
        off = np.linalg.norm(np.column_stack([np.abs(V[:, 0]), V[:, 1:]]) - marks[joint], axis=1)
        where = where * (1 - 0.85 * np.exp(-((off / width) ** 4)))
    back, front = RELIEF[figure]
    gain = front + (back - front) * ramp(-0.35, 0.35, N[:, 1])
    return V + N * (form * gain * where)[:, None]


def plain_chest(V, F, E):
    """Smooths the nipples into the chest: on each side, the sharpest small bump of the front of the chest."""
    form = ((V - relax(V, E, 25)) * vertex_normals(V, F)).sum(1)
    height = V[:, 2] / V[:, 2].max()
    for side in (1, -1):
        x = V[:, 0] * side
        chest = np.nonzero((x > 0.05) & (x < 0.15) & (height > 0.66) & (height < 0.78) & (V[:, 1] < 0))[0]
        tip = chest[form[chest].argmax()]
        n = vertex_normals(relax(V, E, 60), F)[tip]
        u = np.cross(n, [0, 0, 1.0])
        u /= np.linalg.norm(u)
        frame = np.stack([u, np.cross(n, u), n], 1)
        q = (V - V[tip]) @ frame
        r = np.where(np.linalg.norm(q, axis=1) < 0.05, np.hypot(q[:, 0], q[:, 1]), 1)
        # The chest as a bowed patch fitted to the skin round the nipple, laid over it.
        bow = lambda p: np.stack([np.ones(len(p)), p[:, 0], p[:, 1], p[:, 0] ** 2, p[:, 0] * p[:, 1], p[:, 1] ** 2], 1)  # noqa: E731
        ring, patch = (r > 0.015) & (r < 0.032), r < 0.024
        fit = np.linalg.lstsq(bow(q[ring] / 0.03), q[ring, 2], rcond=None)[0]
        own = np.clip((r[patch] - 0.011) / 0.013, 0, 1)
        own = own * own * (3 - 2 * own)
        V = V.copy()
        V[patch] += frame[:, 2] * ((1 - own) * (bow(q[patch] / 0.03) @ fit - q[patch, 2]))[:, None]
    return V


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def womanly(V, limb):
    """Her proportions: the source gives the woman a man's neck and shoulders. A smooth map of space, the same on both
    sides, that keeps her height, stance and hands where they are. Heights are those of the posed figure."""
    side = np.where(V[:, 0] < 0, -1.0, 1.0)
    x, y, z = np.abs(V[:, 0]), V[:, 1].copy(), V[:, 2].copy()
    arm = np.clip(limb[:, 0] + limb[:, 1], 0, 1)
    trunk = 1 - arm

    # Bust: the volume comes in from the sides to a modest, rounded form that is fullest towards the middle.
    front = step(-0.03, -0.09, y) * trunk
    level = np.exp(-(((z - 1.185) / 0.052) ** 4))
    y -= 0.012 * front * np.exp(-((x / 0.075) ** 4) - ((z - 1.172) / 0.036) ** 2)
    y += 0.018 * front * level * step(0.080, 0.135, x)
    x -= 0.022 * front * level * step(0.050, 0.125, x)
    x -= 0.004 * trunk * level * step(0.085, 0.120, x)

    # Arms slimmer, most at the shoulder; they stay against the body down to the armhole.
    axis = np.stack([np.interp(z, [0.818, 1.07, 1.30], [0.275, 0.195, 0.150]), np.interp(z, [0.818, 1.07, 1.30], [-0.04, 0.03, 0.004])], 1)
    slim = 0.13 * arm * step(0.98, 1.12, z)
    x, y = x - slim * (x - axis[:, 0]), y - slim * (y - axis[:, 1])

    # Shoulders narrower and sloping; the arms follow and come back to their place at the hands.
    x -= arm * np.interp(z, [0.70, 0.84, 1.16], [0.006, 0.008, 0.026]) + 0.019 * trunk * step(0.040, 0.150, x) * step(1.17, 1.29, z)
    z -= 0.020 * step(0.035, 0.150, x) * step(1.05, 1.29, z) + 0.013 * step(0.115, 0.180, x) * step(1.21, 1.32, z)

    # Neck slim and long, narrowing jaw, small chin.
    width = np.interp(z, [1.36, 1.38, 1.40, 1.415, 1.43, 1.445, 1.46, 1.48, 1.505, 1.53, 1.56],
                      [1, 1, 0.975, 0.930, 0.885, 0.850, 0.845, 0.880, 0.94, 0.98, 1])
    x -= (1 - width) * 0.075 * np.tanh(x / 0.075)
    y -= 0.005 * step(-0.03, 0.02, y) * np.exp(-(((z - 1.43) / 0.035) ** 2)) * step(0.09, 0.05, x)
    chin = np.exp(-(((z - 1.432) / 0.020) ** 2) - (x / 0.045) ** 2) * step(-0.08, -0.12, y)
    x, y, z = x * (1 - 0.14 * chin), y - 0.003 * chin, z + 0.006 * chin
    # In profile the mouth sits a little behind the line from the nose to the chin.
    y += 0.0035 * np.exp(-(((z - 1.466) / 0.016) ** 4) - (x / 0.030) ** 4) * step(-0.10, -0.13, y)
    y += 0.0025 * np.exp(-(((z - 1.505) / 0.013) ** 2) - (x / 0.018) ** 2) * step(-0.13, -0.155, y)
    lips = np.exp(-(((z - LIPS[1]) / 0.012) ** 4) - (x / 0.021) ** 4) * step(-0.12, -0.14, y)
    corner = np.exp(-(((x - LIPS[0]) / 0.008) ** 2) - ((z - LIPS[1]) / 0.012) ** 2) * step(-0.10, -0.12, y)
    y, z = y - 0.0016 * lips, z + 0.16 * lips * (z - LIPS[1]) + 0.0012 * corner
    return np.column_stack([side * x, y, z])


def round_lips(V, E):
    """Her lips and chin rounded from side to side: the sculpt folds them along the middle."""
    x, z = np.abs(V[:, 0]), V[:, 2]
    here = np.exp(-((x / 0.005) ** 4)) * step(0.028, 0.022, np.abs(z - LIPS[1] + 0.008)) * step(-0.12, -0.13, V[:, 1])
    run = np.abs(V[E[:, 0]] - V[E[:, 1]])
    rows = E[(run[:, 0] > 2 * run[:, 2]) & (here[E] > 0.001).all(1)]
    here = here * np.isin(np.arange(len(V)), rows)
    V = V.copy()
    V[:, 1] += here * (relax(V[:, 1:2], rows, 30)[:, 0] - V[:, 1])
    return V


def load(figure, level):
    """Dense posed figure: vertices, quads, per-corner UVs, island ids, limb weights and landmarks."""
    src = bpy.data.objects[f"GEO-body_{figure}_realistic"]
    eyes = [bpy.data.objects[f"GEO-body_{figure}_realistic.eye.{s}"] for s in "LR"]
    origin = np.array(src.matrix_world.translation)
    centres = [np.array(e.matrix_world.translation) - origin for e in eyes]
    me = src.data
    base = coords(me)
    islands = uv_islands(me)
    atlas = pack_islands(me, islands, base)
    faces = [tuple(p.vertices) for p in me.polygons]
    j = joints(base, figure)
    E = np.array([e.vertices[:] for e in me.edges])
    bones = skeleton(j)
    W = heat_weights(base, faces, bones)
    W, bones = add_fingers(W, bones, base, E, j["wrist"])
    for _ in range(3):
        W = 0.5 * W + 0.5 * neighbour_mean(W, E, len(base))

    for i in range(W.shape[1]):
        me.attributes.new(f"w{i}", "FLOAT", "POINT").data.foreach_set("value", W[:, i])
    me.attributes.new("socket", "INT", "FACE").data.foreach_set("value", eye_sockets(base, faces).astype(np.int32))
    me.attributes.new("island", "INT", "FACE").data.foreach_set("value", islands)
    md = src.modifiers["Multires"]
    md.levels = md.render_levels = level
    dense = bpy.data.meshes.new_from_object(src.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    V = coords(dense)
    F = np.empty(len(dense.loops), np.int64)
    dense.loops.foreach_get("vertex_index", F)
    F = F.reshape(-1, 4)
    UV = np.empty(len(dense.loops) * 2)
    dense.uv_layers[0].data.foreach_get("uv", UV)
    island = np.empty(len(dense.polygons), np.int64)
    dense.attributes["island"].data.foreach_get("value", island)
    socket = np.empty(len(dense.polygons), np.int64)
    dense.attributes["socket"].data.foreach_get("value", socket)
    Wd = np.empty((len(V), W.shape[1]))
    col = np.empty(len(V))
    for i in range(W.shape[1]):
        dense.attributes[f"w{i}"].data.foreach_get("value", col)
        Wd[:, i] = col
    Wd = np.clip(Wd, 0, None)
    Wd /= Wd.sum(1, keepdims=True)
    bpy.data.meshes.remove(dense)

    keep = socket == 0
    F, UV, island = F[keep], UV.reshape(-1, 4, 2)[keep], island[keep]
    E = edge_pairs(F)
    rim = boundary_edges(F)
    lids, lash = np.zeros(len(V)), np.zeros(len(V))
    for c in centres:
        V, w, s = close_lids(V, rim, c)
        lids, lash = np.maximum(lids, w), np.maximum(lash, s)
    margins = np.unique(rim)
    for _ in range(12):
        V[margins] = neighbour_mean(V, rim, len(V))[margins]
    free = np.ones(len(V))
    free[margins] = 0               # the margins stay together while the lids are smoothed
    passes, reach = LID_SMOOTH[figure]
    round_eye = np.min([np.where(V[:, 1] < c[1], np.hypot(V[:, 0] - c[0], V[:, 2] - c[2]), 1) for c in centres], axis=0)
    folds = np.clip((reach + 0.008 - round_eye) / 0.008, 0, 1) if reach else 0
    soft = (np.clip(np.maximum(lids * 1.5, folds), 0, 1) * free)[:, None]
    for _ in range(passes):
        V += soft * 0.5 * (neighbour_mean(V, E, len(V)) - V)

    scale_rot, shift = atlas                # one similarity per island: into a single 0..1 square
    UV = np.einsum("fij,fcj->fci", scale_rot[island], UV) + shift[island][:, None]

    names = [b[0] for b in bones]
    P, posed = pose(V, Wd, bones, j, figure)
    floor = P[:, 2].min()
    P[:, 2] -= floor
    for k, v in posed.items():
        posed[k] = v - (np.array([0, 0, floor]) if isinstance(v, np.ndarray) else floor)
    posed["eye"] = centres[0] - [0, 0, floor]
    parts = ("arm", "forearm", "hand", *(f"{finger}{i}" for finger in FINGERS for i in (1, 2, 3))), ("thigh", "shin", "foot")
    limb = np.stack([sum(Wd[:, names.index(f"{b}.{s}")] for b in part) for part in parts for s in "LR"], 1)
    if figure == "female":
        P = round_lips(womanly(P, limb), E)
        for k in ("shoulder", "elbow", "wrist", "knuckle"):
            posed[k] = womanly(posed[k][None], np.array([[1.0, 0, 0, 0]]))[0]
    P = deepen(plain_chest(P, F, E), F, E, limb, posed, figure)
    return dict(V=P, F=F, UV=UV, island=island, limb=limb, lash=lash, marks=posed, bun_uv=(scale_rot[-1], shift[-1]))


def uv_islands(me):
    """Island id per face, from shared UV corners."""
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers[0].data.foreach_get("uv", uv)
    uv = np.round(uv.reshape(-1, 2), 5)
    parent = list(range(len(me.polygons)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    seen = {}
    for p in me.polygons:
        for li in p.loop_indices:
            key = (me.loops[li].vertex_index, *uv[li])
            if key in seen:
                parent[find(p.index)] = find(seen[key])
            else:
                seen[key] = p.index
    roots = [find(i) for i in range(len(parent))]
    order = {r: k for k, r in enumerate(sorted(set(roots)))}
    return np.array([order[r] for r in roots], np.int32)


def island_weight(centre, area, eye_z):
    """Texel density by body part: the face and ears get the most, then hands and feet; the mouth cavity almost none."""
    if centre[2] > eye_z - 0.13 and abs(centre[0]) < 0.1:
        return 0.2 if area < 0.01 and abs(centre[0]) < 0.05 else 1.6
    if abs(centre[0]) > 0.24 and centre[2] < 1.0 or centre[2] < 0.12:
        return 1.25
    return 1.0


def pack_islands(me, islands, base):
    """Packs the source's 32 texture tiles into one square; returns a similarity (2x2, shift) per island.

    The last entry belongs to the bun, a disc of diameter 1 that is not part of the source.
    """
    count = islands.max() + 1
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    eye_z = base[:, 2].max() - 0.11
    verts, faces, owner, first = [], [], [], {}
    for p, i in zip(me.polygons, islands):
        faces.append([len(verts) + k for k in range(len(p.vertices))])
        verts += [uv[k] for k in p.loop_indices]
        owner += [i] * len(p.vertices)
    verts, owner = np.array(verts), np.array(owner)
    world, flat, centre = np.zeros(count), np.zeros(count), np.zeros((count, 3))
    for p, f, i in zip(me.polygons, faces, islands):
        q = verts[f]
        flat[i] += abs(np.sum(q[:, 0] * np.roll(q[:, 1], -1) - q[:, 1] * np.roll(q[:, 0], -1))) / 2
        world[i] += p.area
        centre[i] += np.array(p.center) * p.area
    centre /= world[:, None]
    size = np.array([np.sqrt(world[i] / flat[i]) * island_weight(centre[i], world[i], eye_z) for i in range(count)])
    verts = verts * size[owner][:, None]
    disc = 0.5 * 0.13 * np.stack([np.cos(np.linspace(0, 2 * np.pi, 48, endpoint=False)), np.sin(np.linspace(0, 2 * np.pi, 48, endpoint=False))], 1)
    faces.append(list(range(len(verts), len(verts) + 48)))
    verts, owner = np.vstack([verts, disc]), np.concatenate([owner, np.full(48, count)])

    pm = bpy.data.meshes.new("pack")
    flat3 = np.column_stack([verts, owner])      # the island id is the height, so islands never weld
    pm.from_pydata(flat3.tolist(), [], faces)
    layer = pm.uv_layers.new(name="UVMap")
    loop_vertex = np.empty(len(pm.loops), np.int64)
    pm.loops.foreach_get("vertex_index", loop_vertex)
    layer.data.foreach_set("uv", verts[loop_vertex].ravel())
    ob = bpy.data.objects.new("pack", pm)
    bpy.context.scene.collection.objects.link(ob)
    for o in bpy.context.scene.objects:
        o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=1e-6)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=0.006, shape_method="CONVEX")
    bpy.ops.object.mode_set(mode="OBJECT")
    # welding renumbered the vertices, so match loops through their positions in the flat layout
    lv = np.empty(len(pm.loops), np.int64)
    pm.loops.foreach_get("vertex_index", lv)
    pos = coords(pm)[lv]
    out = np.empty(len(pm.loops) * 2)
    pm.uv_layers[0].data.foreach_get("uv", out)
    out = out.reshape(-1, 2)
    own = np.round(pos[:, 2]).astype(int)
    M, S = np.zeros((count + 1, 2, 2)), np.zeros((count + 1, 2))
    for i in range(count + 1):
        sel = own == i
        src = pos[sel][:, :2]
        dst = out[sel]
        A = np.column_stack([src[:, 0], -src[:, 1], np.ones(len(src)), np.zeros(len(src))])
        B = np.column_stack([src[:, 1], src[:, 0], np.zeros(len(src)), np.ones(len(src))])
        (a, b, tx, ty), *_ = np.linalg.lstsq(np.vstack([A, B]), np.concatenate([dst[:, 0], dst[:, 1]]), rcond=None)
        err = np.abs(A @ [a, b, tx, ty] - dst[:, 0]).max()
        assert err < 1e-4, (i, err)
        k = size[i] if i < count else 0.13
        M[i], S[i] = np.array([[a, -b], [b, a]]) * k, (tx, ty)
    bpy.data.objects.remove(ob)
    return M, S
