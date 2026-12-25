"""Packs the arrays and textures from build_body.py into public/models/body-<figure>.glb, and writes the
orthographic frames of the figure's pictures to public/body/<figure>/views.json (see render_views.mjs).

  python3 scripts/body/pack_glb.py <work dir>        (needs numpy and Pillow)

One mesh, one material. Attributes use the integer formats of KHR_mesh_quantization, which three.js
GLTFLoader reads without a decoder. `_BODY` holds, per vertex, the signed arm weight (left +, right -),
the signed leg weight, whether the vertex is cloth, and whether it is on the
rounded edge of a garment, which has no room of its own in the textures. Textures: a tangent-space normal map, and a data
map with occlusion (R), hair pigment (G) and lip tint (B).
"""

import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
NORMAL_QUALITY, DATA_QUALITY = 90, 88
PICTURE = (1240, 3000)                       # pixels of a printed view
FILLS = 0.965                                # share of the picture's height the figure takes
FLOAT, UINT32, USHORT, BYTE = 5126, 5125, 5123, 5120


def jpeg(path, quality):
    out = io.BytesIO()
    Image.open(path).convert("RGB").save(out, "JPEG", quality=quality, subsampling=0, optimize=True, progressive=True)
    return out.getvalue()


def write_views(position, figure):
    lo, hi = position.min(0), position.max(0)
    width, height = 2 * float(np.abs(position[:, 0]).max()), float(hi[1] - lo[1])
    half_h = height / FILLS / 2
    half_w = half_h * PICTURE[0] / PICTURE[1]
    middle = float(lo[1] + hi[1]) / 2
    frame = lambda s: {"left": round(-s * half_w, 5), "right": round(s * half_w, 5),  # noqa: E731
                       "bottom": round(middle - half_h, 5), "top": round(middle + half_h, 5)}
    out = os.path.join(ROOT, "public", "body", figure)
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "views.json"), "w") as fh:
        json.dump({
            "width": PICTURE[0], "height": PICTURE[1],
            "units": f"metres, axes of body-{figure}.glb (+Y up, figure faces +Z, anatomical left +X)",
            "mapping": "imageX = (x - left) / (right - left) * width; imageY = (top - y) / (top - bottom) * height; "
                       "pixel (0,0) is the top-left corner",
            "front": frame(1), "back": frame(-1),
            "size": {"width": round(width, 5), "height": round(height, 5)},
        }, fh, indent=2)
        fh.write("\n")


def pack(work, figure):
    m = np.load(os.path.join(work, f"{figure}.npz"))
    axes = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)  # noqa: E731   Blender Z-up to glTF Y-up
    position = axes(m["V"]).astype("<f4")
    write_views(position, figure)
    signed = lambda a: np.clip(np.round(a * 127), -127, 127).astype("<i1")  # noqa: E731
    pad = lambda a: np.column_stack([a, np.zeros(len(a), a.dtype)])  # noqa: E731
    limb = m["limb"]
    body = np.stack([limb[:, 0] - limb[:, 1], limb[:, 2] - limb[:, 3], (m["kind"] == 1).astype(float), m["hem"].astype(float)], 1)
    uv = np.stack([m["UV"][:, 0], 1 - m["UV"][:, 1]], 1)
    index = m["T"].astype("<u2" if len(position) < 65536 else "<u4").ravel()
    views, accessors, blob = [], [], bytearray()

    def add(data, target=None, stride=None):
        while len(blob) % 4:
            blob.append(0)
        view = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)}
        if target:
            view["target"] = target
        if stride:
            view["byteStride"] = stride
        blob.extend(data)
        views.append(view)
        return len(views) - 1

    def attribute(array, kind, component, normalized=False, stride=None, bounds=False):
        a = {"bufferView": add(array.tobytes(), 34962, stride), "componentType": component, "count": len(array), "type": kind}
        if normalized:
            a["normalized"] = True
        if bounds:
            a["min"], a["max"] = array.min(0).tolist(), array.max(0).tolist()
        accessors.append(a)
        return len(accessors) - 1

    attributes = {
        "POSITION": attribute(position, "VEC3", FLOAT, bounds=True),
        "NORMAL": attribute(pad(signed(axes(m["N"]))), "VEC3", BYTE, True, 4),
        "TANGENT": attribute(np.column_stack([signed(axes(m["tangent"])), signed(m["hand"][:, None])]), "VEC4", BYTE, True, 4),
        "TEXCOORD_0": attribute(np.round(uv * 65535).astype("<u2"), "VEC2", USHORT, True, 4),
        "_BODY": attribute(signed(body), "VEC4", BYTE, True, 4),
    }
    accessors.append({"bufferView": add(index.tobytes(), 34963), "componentType": USHORT if index.dtype == "<u2" else UINT32,
                      "count": len(index), "type": "SCALAR"})
    images = [{"bufferView": add(jpeg(os.path.join(work, f"{figure}-{name}.png"), q)), "mimeType": "image/jpeg", "name": f"{figure}-{name}"}
              for name, q in (("normal", NORMAL_QUALITY), ("data", DATA_QUALITY))]
    while len(blob) % 4:
        blob.append(0)
    gltf = {
        "asset": {"version": "2.0", "generator": "AURA scripts/body",
                  "copyright": "Derived from Blender Studio Human Base Meshes, CC0"},
        "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": f"body-{figure}"}],
        "meshes": [{"name": f"body-{figure}", "primitives": [{"attributes": attributes, "indices": len(accessors) - 1, "material": 0}]}],
        "materials": [{"name": "body", "normalTexture": {"index": 0}, "occlusionTexture": {"index": 1},
                       "pbrMetallicRoughness": {"baseColorFactor": [0.62, 0.47, 0.38, 1], "metallicFactor": 0, "roughnessFactor": 0.5}}],
        "textures": [{"source": 0, "sampler": 0}, {"source": 1, "sampler": 0}], "images": images,
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}],
    }
    text = json.dumps(gltf, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    path = os.path.join(ROOT, "public", "models", f"body-{figure}.glb")
    with open(path, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(blob)))
        fh.write(struct.pack("<II", len(text), 0x4E4F534A) + text)
        fh.write(struct.pack("<II", len(blob), 0x004E4942) + bytes(blob))
    print(f"{path}: {os.path.getsize(path):,} bytes, {len(index) // 3:,} triangles, {len(position):,} vertices, "
          + ", ".join(f"{i['name']} {views[i['bufferView']]['byteLength']:,}" for i in images))


if __name__ == "__main__":
    for name in ("female", "male"):
        if os.path.exists(os.path.join(sys.argv[1], f"{name}.npz")):
            pack(sys.argv[1], name)
