"""The 41 pain-marker anchors of a figure: each region is placed from skeletal landmarks and ray-cast onto the web mesh."""

import json
import math

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc


def rays(m, figure):
    """(region, side, surface, origin, direction) in Blender axes for the left side; right is mirrored.

    front/back anchors are what the camera sees first along -Y/+Y; edge anchors are cast from a point
    inside the body outwards, so they land on the silhouette whatever hangs beside it (the hands).
    """
    gh, el, wr, mcp, hip, kn, an, eye = (m[k] for k in ("shoulder", "elbow", "wrist", "knuckle", "hip", "knee", "ankle", "eye"))
    c7 = m["neck"]
    back = c7 - hip[2]
    level = lambda f: c7 - f * back  # noqa: E731
    lerp = lambda a, b, t: a + t * (b - a)  # noqa: E731
    FRONT, BACK = np.array([0.0, 1.0, 0.0]), np.array([0.0, -1.0, 0.0])
    fr = lambda x, z: (np.array([x, -2.0, z]), FRONT)  # noqa: E731
    bk = lambda x, z: (np.array([x, 2.0, z]), BACK)  # noqa: E731
    arm_axis = (el - gh) / np.linalg.norm(el - gh)
    arm_out = np.array([1.0, 0, 0]) - arm_axis[0] * arm_axis
    up = math.radians(38)
    blade = {"female": 0.088, "male": 0.104}[figure]
    chest = {"female": 0.078, "male": 0.080}[figure]
    out = []
    for region, side, surface, o, d in [
        ("head", "centre", "front", *fr(0.0, eye[2] + 0.042)),
        ("neck", "centre", "back", *bk(0.0, lerp(c7, eye[2], 0.24))),
        ("neck", "left", "edge", np.array([0.0, 0.0, lerp(c7, eye[2], 0.30)]), np.array([1.0, 0, 0])),
        ("shoulder", "left", "edge", gh, np.array([math.cos(up), 0, math.sin(up)])),
        ("shoulder_blade", "left", "back", *bk(blade, level(0.27))),
        ("upper_back", "centre", "back", *bk(0.0, level(0.20))),
        ("mid_back", "centre", "back", *bk(0.0, level(0.46))),
        ("lower_back", "left", "back", *bk(0.044, level(0.74))),
        ("lower_back", "centre", "back", *bk(0.0, level(0.74))),
        ("chest", "left", "front", *fr(chest, level(0.29))),
        ("chest", "centre", "front", *fr(0.0, level(0.29))),
        ("abdomen", "centre", "front", *fr(0.0, level(0.66))),
        ("upper_arm", "left", "edge", lerp(gh, el, 0.48), arm_out / np.linalg.norm(arm_out)),
        ("elbow", "left", "back", *bk(el[0] - 0.010, el[2] - 0.026)),             # the point of the elbow, not the joint line
        ("forearm", "left", "front", *fr(*lerp(el, wr, 0.36)[[0, 2]])),
        ("hand", "left", "front", *fr(*lerp(wr, mcp, 0.62)[[0, 2]])),
        ("hip", "left", "edge", hip - [0, 0, 0.015], np.array([1.0, 0, 0])),
        ("glute", "left", "back", *bk(0.080, hip[2] - 0.02)),
        ("thigh_front", "left", "front", *fr(*lerp(hip, kn, 0.50)[[0, 2]])),
        ("thigh_back", "left", "back", *bk(*lerp(hip, kn, 0.55)[[0, 2]])),
        ("knee", "left", "front", *fr(kn[0], kn[2] + 0.02)),
        ("shin", "left", "front", *fr(*lerp(kn, an, 0.42)[[0, 2]])),
        ("calf", "left", "back", *bk(*lerp(kn, an, 0.30)[[0, 2]])),
        ("foot", "left", "front", an + [0.012, -0.30, 0.20], np.array([0.0, 0.7071, -0.7071])),
    ]:
        out.append((region, side, surface, np.asarray(o, float), d))
        if side == "left":
            out.append((region, "right", surface, np.asarray(o, float) * [-1, 1, 1], d * [-1, 1, 1]))
    return out


def write(mesh, marks, figure, path):
    V, T, N = mesh["V"], mesh["T"], mesh["N"]
    verts = [Vector(v) for v in V]
    tree = BVHTree.FromPolygons(verts, T.tolist())
    to_gltf = lambda v: [round(float(v[0]), 5), round(float(v[2]), 5), round(float(-v[1]), 5)]  # noqa: E731
    anchors = []
    for region, side, surface, o, d in rays(marks, figure):
        d = Vector(d).normalized()
        if surface == "edge":      # outermost exit among parallel rays through the body: the silhouette point
            hits = [exit_point(tree, Vector(o) + Vector((0, dy, 0)), d) for dy in np.linspace(-0.05, 0.05, 41)]
            loc, idx = max((h for h in hits if h), key=lambda h: h[0].dot(d))
        else:
            loc, _, idx, _ = tree.ray_cast(Vector(o), d)
        if loc is None:
            raise RuntimeError(f"anchor ray missed: {region}/{side}")
        w = poly_3d_calc([verts[i] for i in T[idx]], loc)
        n = sum((np.asarray(N[i]) * wi for i, wi in zip(T[idx], w)), np.zeros(3))
        anchors.append({"region": region, "side": side, "position": to_gltf(loc), "normal": to_gltf(n / np.linalg.norm(n)), "surface": surface})
    with open(path, "w") as fh:
        json.dump(anchors, fh, indent=2)
        fh.write("\n")


def exit_point(tree, o, d):
    """Where a ray from inside the body first leaves it, looking past the layers under a hem."""
    loc, _, idx, dist = tree.ray_cast(o, d)
    while loc is not None:
        nxt, _, i2, step = tree.ray_cast(loc + d * 1e-4, d)
        if nxt is None or step > 0.012:
            break
        loc, idx = nxt, i2
    return (loc, idx) if loc is not None else None
