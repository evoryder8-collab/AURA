"""Build the AURA figures: posed body, garments, hair, web mesh, textures, surface anchors.

Run headless from the repo root, one or both figures:
  Blender -b --factory-startup --disable-autoexec <human_base_meshes_bundle.blend> \
      --python-exit-code 1 --python scripts/body/build_body.py -- --work <scratch dir> [--figure female|male]

It writes <work>/<figure>.npz, <figure>-normal.png, <figure>-data.png and src/features/body/anchors-<figure>.json.
scripts/body/pack_glb.py turns the first three into public/models/body-<figure>.glb. See README.md.
"""

import argparse
import os
import sys

import numpy as np

sys.dont_write_bytecode = True  # no __pycache__ left in the repo
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import anchors  # noqa: E402
import dress  # noqa: E402
import figure  # noqa: E402
import webmodel  # noqa: E402

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
LEVEL = 3                 # the sculpt's finest level


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True)
    ap.add_argument("--figure", choices=["female", "male"])
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
    os.makedirs(args.work, exist_ok=True)
    for name in [args.figure] if args.figure else ["female", "male"]:
        body = figure.load(name, LEVEL)
        parts, flow = dress.dress(body, name)
        mesh, normal, data = webmodel.build(parts, body["marks"], flow)
        if name == "female":
            webmodel.tuck_arms(mesh)
        out = os.path.join(args.work, name)
        np.savez(out + ".npz", **mesh)
        webmodel.save_png(normal * 0.5 + 0.5, out + "-normal.png")
        webmodel.save_png(data, out + "-data.png")
        anchors.write(mesh, body["marks"], name, os.path.join(REPO, "src", "features", "body", f"anchors-{name}.json"))
        print(f"{name}: {len(mesh['T'])} triangles, {len(mesh['V'])} vertices")


if __name__ == "__main__":
    main()
