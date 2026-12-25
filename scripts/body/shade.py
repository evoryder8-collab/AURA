"""The shade every pose throws on itself: ambient occlusion per vertex, for rig.py.

  Blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/body/shade.py -- <in.npz> <out.npy>

`in.npz` holds the triangles `T` and the vertices of every pose `V` (poses, vertices, 3). Distances and strengths are those of
the shade in the web model's own texture (webmodel.py).
"""

import os
import sys

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from webmodel import AO_FAR, AO_NEAR, mesh_object  # noqa: E402


def main():
    source, target = sys.argv[sys.argv.index("--") + 1:]
    data = np.load(source)
    sc = bpy.context.scene
    for o in list(sc.objects):
        bpy.data.objects.remove(o)
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    sc.cycles.device = "GPU"
    sc.cycles.samples = 12
    sc.render.bake.target = "VERTEX_COLORS"
    m = bpy.data.materials.new("ao")
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    emit, node = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeAmbientOcclusion")
    node.samples = 5
    nt.links.new(node.outputs["AO"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], nt.nodes["Material Output"].inputs["Surface"])
    out = []
    for V in data["V"]:
        ob = mesh_object(V, data["T"], "pose")
        ob.data.color_attributes.active_color = ob.data.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
        ob.data.materials.append(m)
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        shade = np.ones(len(V))
        for distance, strength in (AO_NEAR, AO_FAR):
            node.inputs["Distance"].default_value = distance
            bpy.ops.object.bake(type="EMIT")
            px = np.empty(len(V) * 4, np.float32)
            ob.data.color_attributes["ao"].data.foreach_get("color", px)
            shade *= 1 - strength * (1 - np.clip(px.reshape(-1, 4)[:, 0], 0, 1))
        out.append(shade)
        bpy.data.objects.remove(ob)
    np.save(target, np.array(out, np.float32))


main()
