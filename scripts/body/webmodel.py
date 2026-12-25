"""From the dense parts to the light web mesh and its textures.

Everything shares one UV square, so dense and light surfaces correspond through it: both are rasterised
into the atlas and the light mesh's normal map is the dense normal expressed in its own tangent frame.
"""

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from dress import EDGE, FABRIC, HAIR, SKIN, Part, add_hem, boundary, distance_to, edges_of, normals, smooth, smoothstep, turns

SIZE = 2048
TRIANGLES = {"skin": 46000, "fabric": 5200, "hair": 13000, "bun": 4200}
HEM = 0.0004              # vertices this close to a garment's outline belong to its rounded edge
SEAM_ERROR, SEAM_STEP = 0.0004, 0.022       # metres a seam may move, and its longest edge
HEM_STEP, HEM_TURN = 0.004, 15              # metres between the vertices of a garment's outline, and the most it may turn at one
AO_NEAR, AO_FAR = (0.045, 0.55), (0.28, 0.62)       # (distance in metres, strength)


def mesh_object(V, T, name, uv=None):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", np.asarray(V, np.float32).ravel())
    me.loops.add(T.size)
    me.loops.foreach_set("vertex_index", T.astype(np.int32).ravel())
    me.polygons.add(len(T))
    me.polygons.foreach_set("loop_start", np.arange(0, T.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    if uv is not None:
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.asarray(uv, np.float32).ravel())
    me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def join(parts):
    """One dense surface: concatenated arrays plus the part kind per vertex."""
    off = np.cumsum([0] + [len(p.V) for p in parts])
    return dict(V=np.concatenate([p.V for p in parts]), T=np.concatenate([p.T + o for p, o in zip(parts, off)]),
                UV=np.concatenate([p.UV for p in parts]), limb=np.concatenate([p.limb for p in parts]),
                edge=np.concatenate([p.edge for p in parts]), lash=np.concatenate([p.lash for p in parts]), under=np.concatenate([p.under for p in parts]),
                kind=np.concatenate([np.full(len(p.V), p.kind) for p in parts]), offsets=off)


# ------------------------------------------------------------------ ambient occlusion


def occlusion(dense):
    """Ambient occlusion per dense vertex from Cycles, tight and wide, combined into one 0..1 value.

    Skin and hair are baked without the garments, so no dark contact line is burnt into the skin along a hem."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    sc.cycles.device = "GPU"
    sc.cycles.samples = 16
    sc.render.bake.target = "VERTEX_COLORS"
    m = bpy.data.materials.new("ao")
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    emit, node = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeAmbientOcclusion")
    node.samples = 5
    nt.links.new(node.outputs["AO"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], nt.nodes["Material Output"].inputs["Surface"])
    for o in sc.objects:
        o.hide_render = True
    fabric = dense["kind"] == FABRIC
    out, obs = np.ones(len(dense["V"])), []
    for own in (~fabric, fabric):           # the cloth is baked second, over the body
        ids = np.nonzero(own)[0]
        place = np.full(len(out), -1)
        place[ids] = np.arange(len(ids))
        ob = mesh_object(dense["V"][ids], place[dense["T"][own[dense["T"][:, 0]]]], "ao")
        obs.append(ob)
        ob.data.color_attributes.active_color = ob.data.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
        ob.data.materials.append(m)
        for o in sc.objects:
            o.select_set(o is ob)
        bpy.context.view_layer.objects.active = ob
        for distance, strength in (AO_NEAR, AO_FAR):
            node.inputs["Distance"].default_value = distance
            bpy.ops.object.bake(type="EMIT")
            px = np.empty(len(ids) * 4, np.float32)
            ob.data.color_attributes["ao"].data.foreach_get("color", px)
            out[ids] *= 1 - strength * (1 - np.clip(px.reshape(-1, 4)[:, 0], 0, 1))
    for ob in obs:
        bpy.data.objects.remove(ob)
    E = edges_of(dense["T"])
    out = smooth(out[:, None], E, 6)                              # sampling noise
    # Where the hair dives into the skin the vertices beneath are black, and so is the skin that dives under a hem:
    # carry the open surface's value across. Then lay a faint, wide shade beside the cloth.
    skin, hair = dense["kind"] == SKIN, dense["kind"] == HAIR
    near = lambda kind, reach: dense["V"][(dense["kind"] == kind) & (dense["edge"] < reach)]  # noqa: E731
    cloth, line = np.full(len(out), 1.0), np.full(len(out), 1.0)
    cloth[skin] = distance_to(near(FABRIC, 0.012), dense["V"][skin], 0.03)
    line[skin] = distance_to(near(HAIR, 1e-6), dense["V"][skin], 0.03)
    line[hair] = dense["edge"][hair]
    under = (line < 0.0065) | (dense["under"] > -0.0045)
    out[under] = out[~under].mean()
    out = smooth(out, E, 160, under.astype(float), 1.0)[:, 0]
    return out * (1 - 0.14 * np.exp(-np.maximum(cloth - EDGE, 0) / 0.007))


# ------------------------------------------------------------------ light mesh


def seam_edges(part):
    """Edges whose two triangles place them differently in the atlas, as (vertex, vertex)."""
    pair = np.array([[0, 1], [1, 2], [2, 0]])
    ends = part.T[:, pair].reshape(-1, 2)
    uv = part.UV[:, pair].reshape(-1, 4)
    swap = ends[:, 0] > ends[:, 1]
    ends[swap] = ends[swap][:, ::-1]
    uv[swap] = uv[swap][:, [2, 3, 0, 1]]
    order = np.lexsort((ends[:, 1], ends[:, 0]))
    ends, uv = ends[order], uv[order]
    same = (ends[1:] == ends[:-1]).all(1)
    return ends[1:][same & (np.abs(uv[1:] - uv[:-1]).max(1) > 1e-6)]


def seam_chains(edges):
    """The seam network as runs of vertices between its junctions and ends."""
    near = {}
    for a, b in edges.tolist():
        near.setdefault(a, []).append(b)
        near.setdefault(b, []).append(a)
    done, chains = set(), []
    # Junctions first; what is left after them are closed loops, entered anywhere.
    for start in sorted(near, key=lambda v: len(near[v]) == 2):
        for step in near[start]:
            if (start, step) in done:
                continue
            chain = [start, step]
            while len(near[chain[-1]]) == 2 and chain[-1] != start:
                a, b = near[chain[-1]]
                chain.append(b if a == chain[-2] else a)
            done.update(zip(chain, chain[1:]))
            done.update(zip(chain[1:], chain))
            chains.append(np.array(chain))
    return chains


def thin_seams(part):
    """Slides seam vertices together along their own seam, within SEAM_ERROR, and spaces a garment's outline evenly.

    Returns the part and the vertices that carry both."""
    corner = np.column_stack([part.T.ravel(), part.UV.reshape(-1, 2)])
    corner = corner[np.unique(np.round(corner * [1, 1e6, 1e6]).astype(np.int64), axis=0, return_index=True)[1]]
    first = np.searchsorted(corner[:, 0], np.arange(len(part.V) + 1))
    places = lambda v: corner[first[v]:first[v + 1], 1:]  # noqa: E731
    target, kept, V = np.arange(len(part.V)), set(), part.V.copy()
    rim = boundary(part)[0] if part.kind == FABRIC else np.empty((0, 2), int)
    on_rim = set(map(tuple, np.sort(rim, axis=1).tolist()))
    for chain in seam_chains(np.concatenate([seam_edges(part), rim])):
        P = part.V[chain]
        if tuple(sorted(chain[:2].tolist())) in on_rim:
            s = np.concatenate([[0], np.cumsum(np.linalg.norm(P[1:] - P[:-1], axis=1))])
            even = np.linspace(0, s[-1], max(1, round(s[-1] / HEM_STEP)) + 1)
            at = np.unique(np.abs(s[:, None] - even).argmin(0))
            near = np.abs(s[1:-1, None] - s[at]).argmin(1)
            target[chain[1:-1]] = chain[at[near]]
            if len(at) == len(even):
                V[chain[at]] = np.stack([np.interp(even, s, P[:, c]) for c in range(3)], 1)
            kept.update(chain[at].tolist())
            continue
        keep, stack = {0, len(chain) - 1}, [(0, len(chain) - 1)]
        if chain[0] == chain[-1]:
            half = len(chain) // 2
            keep, stack = keep | {half}, [(0, half), (half, len(chain) - 1)]
        while stack:
            i, j = stack.pop()
            if j - i < 2:
                continue
            t = np.linspace(0, 1, j - i + 1)[1:-1, None]
            off = np.linalg.norm(P[i + 1:j] - (P[i] + t * (P[j] - P[i])), axis=1)
            if off.max() > SEAM_ERROR or np.linalg.norm(P[j] - P[i]) > SEAM_STEP:
                k = i + 1 + int(off.argmax()) if off.max() > SEAM_ERROR else (i + j) // 2
                keep.add(k)
                stack += [(i, k), (k, j)]
        at = np.array(sorted(keep))
        inner = np.arange(1, len(chain) - 1)
        target[chain[inner]] = chain[at[np.abs(inner[:, None] - at[None]).argmin(1)]]
        kept.update(chain[at].tolist())
    T, UV = target[part.T], part.UV.copy()
    for f, k in zip(*np.nonzero(T != part.T)):
        options = places(T[f, k])
        UV[f, k] = options[((options - UV[f, k]) ** 2).sum(1).argmin()]     # the same side of the seam
    good = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])
    out = Part(V, T[good], UV[good], part.kind, part.limb, part.edge, under=part.under)
    if len(rim):            # let the cloth next to the outline settle into its new spacing
        inner = (part.edge < 0.012).astype(float)
        inner[sorted(kept)] = 0
        out.V = smooth(V, edges_of(out.T), 30, inner)
    return out, sorted(kept)


def decimate(part, target, name):
    """Collapses edges down to `target` triangles, never at a UV seam, where the texture would smear across islands,
    nor on the outline of a garment, which then gets its hem."""
    part, seam = thin_seams(part)
    ob = mesh_object(part.V, part.T, name, part.UV)
    me = ob.data
    ob.vertex_groups.new(name="free").add(np.setdiff1d(np.arange(len(part.V)), seam).tolist(), 1.0, "REPLACE")
    channels = np.column_stack([part.limb, part.edge, part.under]).astype(np.float32)
    for i, channel in enumerate(channels.T):
        me.attributes.new(f"channel{i}", "FLOAT", "POINT").data.foreach_set("value", np.ascontiguousarray(channel))
    mod = ob.modifiers.new("dec", "DECIMATE")
    mod.ratio, mod.use_collapse_triangulate = min(1.0, target / len(part.T)), True
    mod.vertex_group, mod.vertex_group_factor = "free", 1e-6        # weight 0 pins a vertex
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    n, f = len(out.vertices), len(out.polygons)
    assert len(out.loops) == 3 * f
    print(f"  {name}: {f} triangles, {len(seam)} on seams")
    V, T, UV, channels = np.empty(n * 3), np.empty(3 * f, np.int64), np.empty(6 * f), np.empty((n, 6))
    out.vertices.foreach_get("co", V)
    out.loops.foreach_get("vertex_index", T)
    out.uv_layers[0].data.foreach_get("uv", UV)
    col = np.empty(n)
    for i in range(6):
        out.attributes[f"channel{i}"].data.foreach_get("value", col)
        channels[:, i] = col
    bpy.data.objects.remove(ob)
    light = Part(V.reshape(-1, 3), T.reshape(-1, 3), UV.reshape(-1, 3, 2), part.kind, channels[:, :4], channels[:, 4], under=channels[:, 5])
    if part.kind != FABRIC:
        return light
    turn = turns(light)
    print(f"  {name}: outline of {len(turn)} vertices turns {turn.max():.1f} degrees at most, {np.percentile(turn, 99):.1f} at 99%")
    assert turn.max() < HEM_TURN, "ragged garment edge"
    return add_hem(light)


def submerge(skin, cloths):
    """Presses the covered skin of the light mesh below the cloth, wherever the coarser triangles let it through."""
    trees = [BVHTree.FromPolygons(c.V.tolist(), c.T.tolist()) for c in cloths]
    spots = np.array([(i, j, 3 - i - j) for i in range(4) for j in range(4 - i)]) / 3       # ten to a triangle, corners included
    under = skin.under[skin.T]
    near = np.nonzero(under.max(1) > 0.0015)[0]
    tri, spot = np.nonzero(under[near] @ spots.T > 0.0015)
    corners = skin.T[near[tri]]
    for step in range(12):
        push, through = np.zeros_like(skin.V), 0
        for ids, p in zip(corners, np.einsum("nk,nkc->nc", spots[spot], skin.V[corners])):
            ids = ids[skin.under[ids] > 0]
            for tree in trees:
                at, n, _, _ = tree.find_nearest(p, 0.02)
                if at is None:
                    continue
                above = (p - np.array(at)) @ np.array(n)
                if above > -0.0006:
                    through += 1
                    shift = -np.array(n) * (above + 0.0015)
                    deeper = (push[ids] ** 2).sum(1) < shift @ shift
                    push[ids[deeper]] = shift
        print(f"  skin through the cloth at {through} points")
        if not through:
            return
        skin.V = skin.V + push
    raise AssertionError("skin shows through the cloth")


def unweld(part):
    """glTF vertices: one per distinct (position, UV); normals stay smooth across the UV seams."""
    N = normals(part.V, part.T)
    key = np.column_stack([part.T.ravel(), np.round(part.UV.reshape(-1, 2) * 65535)]).astype(np.int64)
    _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = part.T.ravel()[first]
    return dict(V=part.V[v], N=N[v], UV=np.round(part.UV.reshape(-1, 2)[first] * 65535) / 65535, limb=part.limb[v],
                T=inverse.reshape(-1, 3), kind=np.full(len(v), part.kind),
                hem=((part.kind == FABRIC) & (part.edge < HEM))[v])


def tangents(m):
    """Per-vertex tangent and handedness, quantised exactly as they are stored so the bake cancels the rounding."""
    p, uv, T = m["V"], m["UV"], m["T"]
    e1, e2 = p[T[:, 1]] - p[T[:, 0]], p[T[:, 2]] - p[T[:, 0]]
    d1, d2 = uv[T[:, 1]] - uv[T[:, 0]], uv[T[:, 2]] - uv[T[:, 0]]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    ok = np.abs(det) > 1e-14
    sign = np.where(det < 0, -1.0, 1.0)
    t = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * (sign * ok)[:, None]
    t /= np.maximum(np.linalg.norm(t, axis=1), 1e-20)[:, None]
    area = np.linalg.norm(np.cross(e1, e2), axis=1) * ok
    acc, hand = np.zeros_like(p), np.zeros(len(p))
    for k in range(3):
        for c in range(3):
            acc[:, c] += np.bincount(T[:, k], t[:, c] * area, len(p))
        hand += np.bincount(T[:, k], sign * area, len(p))
    acc -= (acc * m["N"]).sum(1, keepdims=True) * m["N"]
    length = np.linalg.norm(acc, axis=1)
    side = np.cross(m["N"], np.where(np.abs(m["N"][:, :1]) < 0.9, [[1.0, 0, 0]], [[0, 1.0, 0]]))
    acc = np.where((length > 1e-12)[:, None], acc, side)
    m["tangent"] = np.round(acc / np.linalg.norm(acc, axis=1, keepdims=True) * 127) / 127
    m["hand"] = np.where(hand < 0, -1.0, 1.0)
    m["N"] = np.round(m["N"] * 127) / 127
    return m


def merge(meshes):
    off = np.cumsum([0] + [len(m["V"]) for m in meshes])
    out = {k: np.concatenate([m[k] for m in meshes]) for k in ("V", "N", "UV", "limb", "kind", "hem")}
    out["T"] = np.concatenate([m["T"] + o for m, o in zip(meshes, off)])
    return out


# ------------------------------------------------------------------ atlas raster


def rasterise(UV, size):
    """(triangle id, barycentric u, v) per texel for corner UVs (n, 3, 2), vectorised by the triangles' box size."""
    owner = np.full((size, size), -1, np.int64)
    bary = np.zeros((size, size, 2), np.float32)
    q = UV * size - 0.5                              # texel centres at integer coordinates
    lo = np.clip(np.ceil(q.min(1) - 1e-6), 0, size - 1).astype(int)
    hi = np.clip(np.floor(q.max(1) + 1e-6), -1, size - 1).astype(int)
    span = np.maximum(hi - lo + 1, 0)
    a, b, c = q[:, 0], q[:, 1], q[:, 2]
    det = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    live = (span.min(1) > 0) & (np.abs(det) > 1e-9)
    group = np.maximum(span[:, 0], span[:, 1])
    for g in np.unique(group[live]):
        ids = np.nonzero(live & (group == g))[0]
        for chunk in np.array_split(ids, max(1, len(ids) * g * g // 4_000_000 + 1)):
            dy, dx = np.meshgrid(np.arange(g), np.arange(g), indexing="ij")
            x = lo[chunk, 0][:, None] + dx.ravel()[None]
            y = lo[chunk, 1][:, None] + dy.ravel()[None]
            px, py = x - a[chunk, 0][:, None], y - a[chunk, 1][:, None]
            e1, e2, d = b[chunk] - a[chunk], c[chunk] - a[chunk], det[chunk][:, None]
            u = (px * e2[:, 1:2] - py * e2[:, 0:1]) / d
            v = (py * e1[:, 0:1] - px * e1[:, 1:2]) / d
            hit = (u >= -1e-4) & (v >= -1e-4) & (u + v <= 1.0002) & (x < size) & (y < size)
            t = np.broadcast_to(chunk[:, None], hit.shape)[hit]
            owner[y[hit], x[hit]] = t
            bary[y[hit], x[hit], 0], bary[y[hit], x[hit], 1] = u[hit], v[hit]
    return owner, bary


def sample(values, T, owner, bary):
    """Interpolated vertex values at every covered texel: (mask, values)."""
    mask = owner >= 0
    t = T[owner[mask]]
    u, v = bary[mask].T
    return mask, values[t[:, 0]] * (1 - u - v)[:, None] + values[t[:, 1]] * u[:, None] + values[t[:, 2]] * v[:, None]


def fill(image, mask):
    """Fills uncovered texels from coarser averages (pull-push), so filtering and mipmaps never read empty space."""
    if mask.all() or min(mask.shape) < 2:
        return np.where(mask[..., None], image, image[mask].mean(0) if mask.any() else 0)
    h, w = mask.shape
    m = mask.astype(np.float32)[..., None]
    pool = lambda X: X.reshape(h // 2, 2, w // 2, 2, -1).sum((1, 3))  # noqa: E731
    weight = pool(m)
    small = pool(image * m) / np.maximum(weight, 1)
    small = fill(small, weight[..., 0] > 0)
    return np.where(mask[..., None], image, small.repeat(2, 0).repeat(2, 1))


def grow(image, mask, steps):
    """Extends covered texels outwards by averaging covered neighbours, then fills the rest."""
    v, ok = image * mask[..., None], mask.astype(np.float32)
    for _ in range(steps):
        pv, pk = np.pad(v, ((1, 1), (1, 1), (0, 0))), np.pad(ok, 1)
        s = sum(np.roll(np.roll(pv, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1))[1:-1, 1:-1]
        k = sum(np.roll(np.roll(pk, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1))[1:-1, 1:-1]
        new = (ok == 0) & (k > 0)
        v[new], ok[new] = s[new] / k[new][:, None], 1
    return fill(v, ok > 0)


# ------------------------------------------------------------------ painted detail


HAIR_ROOTS = 0.0065       # metres over which the hair turns away from the skin
HAIR_FADE = {"female": 0.010, "male": 0.014}       # metres over which the hairline comes in
BROW = {"female": (0.60, 0.0031, 0.0112), "male": (0.90, 0.0058, 0.0070)}       # strength, half thickness, arch

# Her mouth: half its width, how far below the eyes the lips meet, and the borders of the lips from the middle to the corner.
LIP_HALF, LIP_DROP = 0.0205, 0.066
LIP_AT = [0, 0.13, 0.25, 0.50, 0.73, 0.86, 1.0]
LIP_TOP = [0.0106, 0.0110, 0.0114, 0.0100, 0.0077, 0.0052, -0.0008]
LIP_BOTTOM = [-0.0110, -0.0110, -0.0108, -0.0097, -0.0072, -0.0040, -0.0020]


def pigment(P, kind, edge, lash, marks, flow, in_bun):
    """Darkness of the hair tone at each texel: hair, its soft streaky hairline on both sides, brows, the lash line."""
    if kind == FABRIC:
        return np.zeros(len(P))
    fade = HAIR_FADE[flow.figure]
    near = np.abs(edge) < 3 * fade
    grown = (edge > 0).astype(float)
    grown[near] = smoothstep(-0.45, 0.75, edge[near] / fade + 0.45 * flow.streaks(P[near]))
    if kind == HAIR:
        return np.where(in_bun, 1.0, grown)
    eye = marks["eye"]
    x, z = np.abs(P[:, 0]), P[:, 2] - eye[2]
    t = (x - 0.0125) / 0.043                             # 0 at the nose, 1 at the temple end of the brow
    strength, half, arch = BROW[flow.figure]
    line = 0.0165 + arch * np.sin(np.clip(t, 0, 1) * 2.1) - 0.0035 * np.clip(t, 0, 1) ** 2
    half = half * np.clip(1.15 - 0.80 * t, 0.12, 1)
    brow = np.exp(-(((z - line) / half) ** 2)) * smoothstep(-0.16, 0.20, t) * (1 - smoothstep(0.80, 1.10, t)) * (P[:, 1] < -0.06)
    return np.maximum.reduce([grown, strength * brow, 0.62 * lash])


def lips(P, marks):
    """1 on her lips: a cupid's bow above, a fuller curve below, both measured on the sculpt."""
    across = np.abs(P[:, 0]) / LIP_HALF
    z = P[:, 2] - (marks["eye"][2] - LIP_DROP)
    top = np.interp(across, LIP_AT, LIP_TOP) - z
    bottom = z - np.interp(across, LIP_AT, LIP_BOTTOM)
    return smoothstep(-0.0004, 0.0012, np.minimum(top, bottom)) * (1 - smoothstep(0.94, 1.02, across)) * (P[:, 1] < -0.12)


def seat_hair(dense):
    """At the hairline the hair takes the normal and occlusion of the skin it leaves, so no line shows where they cross."""
    skin = np.nonzero(dense["kind"] == SKIN)[0]
    skin = skin[np.abs(dense["edge"][skin]) < 0.02]
    root = np.nonzero((dense["kind"] == HAIR) & (dense["edge"] < HAIR_ROOTS))[0]
    tree = KDTree(len(skin))
    for i, p in enumerate(dense["V"][skin]):
        tree.insert(p, i)
    tree.balance()
    under = skin[[tree.find(p)[1] for p in dense["V"][root]]]
    own = smoothstep(0.35, 1.0, dense["edge"][root] / HAIR_ROOTS)[:, None]
    N = own * dense["N"][root] + (1 - own) * dense["N"][under]
    dense["N"][root] = N / np.linalg.norm(N, axis=1, keepdims=True)
    dense["ao"][root] = own[:, 0] * dense["ao"][root] + (1 - own[:, 0]) * dense["ao"][under]


def dense_layer(dense, kind, marks, flow, bun_from):
    """Per texel of one kind of surface: normal (3), occlusion, hair pigment, lip tint."""
    T = dense["T"][dense["kind"][dense["T"][:, 0]] == kind]
    owner, bary = rasterise(dense["UV"][dense["kind"][dense["T"][:, 0]] == kind], SIZE)
    mask, vals = sample(np.column_stack([dense["N"], dense["V"], dense["ao"], dense["edge"], dense["lash"]]), T, owner, bary)
    n, P, ao, edge, lash = vals[:, :3], vals[:, 3:6], vals[:, 6], vals[:, 7], vals[:, 8]
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    in_bun = T[owner[mask]][:, 0] >= bun_from
    if kind == HAIR:         # strands finer than the mesh: tilt the normal by the slope of the strand height field
        cap = ~in_bun
        eps, slope = 0.0002, np.zeros((cap.sum(), 3))
        h0 = flow.height(P[cap], True)
        for c in range(3):
            slope[:, c] = (flow.height(P[cap] + np.eye(3)[c] * eps, True) - h0) / eps
        slope -= (slope * n[cap]).sum(1, keepdims=True) * n[cap]
        n[cap] -= slope * smoothstep(0.0, 0.010, edge[cap])[:, None]
        n /= np.linalg.norm(n, axis=1, keepdims=True)
    field = np.zeros((SIZE, SIZE, 6), np.float32)
    red = lips(P, marks) if kind == SKIN and flow.figure == "female" else np.zeros(len(P))
    field[mask] = np.column_stack([n, ao, pigment(P, kind, edge, lash, marks, flow, in_bun), red])
    return grow(field, mask, 3)


def textures(dense, light, marks, flow, bun_from):
    """Tangent-space normal map and the data map (R occlusion, G hair pigment, B lip tint).

    Under a hem the skin runs on below the cloth in the same place of the atlas, so each kind of surface is
    baked on its own and laid over the one below, one texel past its edge."""
    dense["N"] = normals(dense["V"], dense["T"])
    seat_hair(dense)
    B = np.cross(light["N"], light["tangent"]) * light["hand"][:, None]
    B /= np.maximum(np.linalg.norm(B, axis=1), 1e-9)[:, None]
    image, done = np.zeros((SIZE, SIZE, 6), np.float32), np.zeros((SIZE, SIZE), bool)
    for kind in (SKIN, FABRIC, HAIR):
        field = dense_layer(dense, kind, marks, flow, bun_from)
        T = light["T"][light["kind"][light["T"][:, 0]] == kind]
        owner, bary = rasterise(light["UV"][T], SIZE)
        mask, frame = sample(np.column_stack([light["tangent"], B, light["N"]]), T, owner, bary)
        frame = frame.reshape(-1, 3, 3)
        frame /= np.maximum(np.linalg.norm(frame, axis=2, keepdims=True), 1e-9)
        tn = np.linalg.solve(np.transpose(frame, (0, 2, 1)) + np.eye(3) * 1e-6, field[mask][:, :3, None].astype(float))[..., 0]
        tn /= np.linalg.norm(tn, axis=1, keepdims=True)
        tn[tn[:, 2] < 0.1] = [0, 0, 1]                   # a texel beyond the dense surface, never a real slope
        layer = np.zeros_like(image)
        layer[mask] = np.column_stack([tn, field[mask][:, 3:]])
        wide = np.pad(mask, 1)
        wide = np.any([np.roll(np.roll(wide, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)], axis=0)[1:-1, 1:-1]
        image[wide] = grow(layer, mask, 2)[wide]
        done |= wide
    image = grow(image, done, 8)
    image[..., :3] /= np.maximum(np.linalg.norm(image[..., :3], axis=2, keepdims=True), 1e-6)
    return image[..., :3], image[..., 3:]


def build(parts, marks, flow):
    dense = join(parts)
    dense["ao"] = occlusion(dense)
    bun_from = dense["offsets"][-2] if len(parts) == 5 else len(dense["V"]) + 1
    names = {SKIN: "skin", FABRIC: "fabric", HAIR: "hair"}
    light = []
    for i, p in enumerate(parts):
        is_bun = p.kind == HAIR and i == len(parts) - 1 and len(parts) == 5
        light.append(decimate(p, TRIANGLES["bun" if is_bun else names[p.kind]], f"light{i}"))
    submerge(light[0], [p for p in light if p.kind == FABRIC])
    m = tangents(merge([unweld(p) for p in light]))
    normal, data = textures(dense, m, marks, flow, bun_from)
    return m, normal, data


def tuck_arms(m):
    """Her upper arms 2 mm closer to the ribs and the top of each armpit closed, so no light shows through. Done on the
    finished mesh, so that its triangles, seams and textures stay as they are."""
    x, z = m["V"][:, 0], m["V"][:, 2]
    arm = m["limb"][:, 0] - m["limb"][:, 1]
    pit = smoothstep(0.70, 0.84, np.abs(arm)) * (1 - smoothstep(0.122, 0.142, np.abs(x))) * np.exp(-(((z - 1.203) / 0.026) ** 2))
    x -= arm * np.interp(z, [0.84, 1.16], [0, 0.002]) + np.sign(x) * 0.0028 * pit


def save_png(rgb, path):
    """8-bit PNG of the values as they are (no colour management), row 0 at the bottom as in UV space."""
    h, w, _ = rgb.shape
    img = bpy.data.images.new("out", w, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.dstack([np.clip(rgb, 0, 1), np.ones((h, w))]).astype(np.float32).ravel())
    img.filepath_raw, img.file_format = path, "PNG"
    img.save()
    bpy.data.images.remove(img)
