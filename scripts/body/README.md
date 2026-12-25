# AURA figures: source, licence and rebuild

These scripts build the two figures, `female` and `male`, that Session Mode, the client's check-in, the client profile and the printed report show. Which one a client sees comes from the `figure` field of their record.

| Output (per figure) | What it is |
| --- | --- |
| `public/models/body-<figure>.glb` | Web model, 2.0 to 2.4 MB: one mesh of 69,000 (male) or 85,000 (female) triangles, a tangent-space normal map and a data map (occlusion in red, hair in green, lip tint in blue). Integer vertex formats (`KHR_mesh_quantization`), so three.js `GLTFLoader` reads it without a decoder. |
| `public/models/move-<figure>.bin` | What the figure needs to move, 0.4 to 0.5 MB, gzipped: joints and weights per vertex, and how skin, cloth and shade settle at a few angles of each measured movement. Only a movement card fetches it. It belongs to exactly one build of the web model. |
| `src/features/body/joints-<figure>.json` | Where the joints are; `src/features/body/pose.ts` poses them. |
| `public/body/<figure>/move/*.webp` | Every movement every 10 degrees, for when the live figure cannot be drawn. |
| `src/features/body/anchors-<figure>.json` | 41 pain-marker anchors, ray-cast onto the exported mesh. |
| `public/body/<figure>/front.png`, `back.png` | Pictures for the printed report: 1240 × 3000 px, transparent, light, clear on white paper. |
| `public/body/<figure>/front.webp`, `back.webp` | Pictures lit exactly like the live figure, 1200 px tall, transparent. Used for thumbnails, while the model loads and when WebGL is unavailable. |
| `public/body/<figure>/views.json` | The orthographic frame of those pictures in model coordinates. |

## Source and licence

The bodies are `GEO-body_female_realistic` and `GEO-body_male_realistic` from the **Human Base Meshes** bundle 1.4.1 by Blender Studio, licensed **CC0** according to the asset metadata inside the file.

- Archive: <https://download.blender.org/demo/asset-bundles/human-base-meshes/>, `human-base-meshes-bundle-v1.4.1`
  (sha256 `811f43accbb31a88266d932f8f5563b2d13586fca0ba2693aad1f5fe582b3515`)

Garments and hair are made by these scripts. `public/models/CREDITS.md` credits the source. Do not commit the downloaded archive. Treat the `.blend` as untrusted data and always start Blender with `--disable-autoexec`.

## What the build does

1. **Body** (`figure.py`): evaluates the sculpt at multires level 3 (about 677,000 vertices); computes bone-heat weights for a small skeleton fitted to the mesh; brings the arms to about 15 degrees from vertical with the hands clear of the thighs; gives every finger bones of its own (`FINGERS`), found from the rings of vertices that run round it, and lets the hand hang loose (`CURL`, `THUMB`); closes the eyelids and removes the eye sockets; smooths the nipples into the chest; gives the woman her own proportions (`womanly`); raises the sculpted muscle relief (`RELIEF`), leaving the head, hands and feet as sculpted and elbows and knees nearly so; packs all UV islands into one atlas.
   `womanly` is needed because the source sculpts her with a man's neck and shoulders. It is one smooth map of space, the same on both sides: slimmer neck and upper arms, narrower sloping shoulders, a softer jaw, smaller chin, fuller lips and a modest bust; in profile her mouth stays behind the line from nose to chin. Height, stance and hands stay as they are. The lip border (`LIP_*` in `webmodel.py`) and the points in `TOP` are measured on the result, so check them again after changing it.
2. **Garments and hair** (`dress.py`): each piece is cut from the body along a smooth signed distance, so its edge is a curve and not a row of mesh faces. The top is drawn like a pattern: neckline and armhole are smooth curves through the points in `TOP`. Cloth is a taut membrane over a softened body, 2.3 mm off the skin and 1.4 mm at the edge; its outline is ironed into a smooth ring that spans the hollows it crosses, and the skin dives under it so it cannot show through. Hair rises out of the skin at the hairline with grooves along the strands; hers ends in a low twisted bun.
3. **Web model** (`webmodel.py`): bakes occlusion in Cycles, the skin without the garments so no dark line is burnt along a hem; decimates every piece with its UV seams pinned; and bakes normals, occlusion, hair tone, brows, lash line and her lip tint from the dense surface. A garment's outline is spaced evenly, every 4 mm, and kept out of the decimation; its rolled hem is added afterwards. Covered skin that the coarser triangles leave above the cloth is pressed below it. The build stops if an outline turns by more than 15 degrees at any vertex, or if skin still shows through. Last, `tuck_arms` brings her upper arms up to 5 mm closer so no light shows through the armpits; it only moves finished vertices, so triangles, seams and textures stay as they are. Skin, cloth and hair are baked separately and overlaid, so nothing bleeds across a hem.
4. **Anchors** (`anchors.py`): places each region from body landmarks and ray-casts it onto the exported mesh.
5. **Packing** (`pack_glb.py`): writes the GLB and `views.json`.
6. **Pictures** (`render_views.mjs`, `print_view.js`): renders the stills in a browser, with the app's own runtime for the `.webp` files.
7. **Movement** (`rig.py`, after every rebuild of the web model): finds the joints on the finished model and gives every vertex its share of them, in ladders of helper joints so that spine, shoulder and neck bend along their length. No blend of joints can open an armpit or fold a belly, so for a few angles of each movement (`KEYS`) the skin and cloth are settled: they keep their own lengths as well as they can while the bones turn (`Flesh.settle`), and hems hold on to the skin beneath them. A lattice of points inside the body (`filling`) keeps its lengths as well, with the upper arm's bone in it, or a raised shoulder would twist thin like a sweet wrapper. `shade.py` then bakes the occlusion of every settled pose in Blender. The shader blends between neighbouring angles (`JOINTS` in `skin.ts`). The poses are not written down twice: `poses.mjs` asks the app's own `pose.ts` for them, so changing a pose means running this step again.
8. **Movement pictures** (`render_moves.mjs`): the stills, drawn by the app's own code.

## Rebuild

```sh
# 1. Unpack the bundle in a scratch directory (not the repo) and check its sha256 against the value above

# 2. Build both figures (from the repo root; --figure female|male builds one)
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec \
  <scratch>/human_base_meshes_bundle.blend \
  --python-exit-code 1 --python scripts/body/build_body.py -- --work <scratch>/build
python3 scripts/body/pack_glb.py <scratch>/build

# 3. Render the pictures through a running `npm run dev`
node scripts/body/render_views.mjs http://127.0.0.1:5173/

# 4. Let both figures move, then render those stills (rig.py --draft leaves out the shade, for a quick look)
python3 scripts/body/rig.py
node scripts/body/render_moves.mjs http://127.0.0.1:5173/

# 5. Check the anchors against the models, then look at them on the pictures
python3 scripts/body/check_anchors.py
python3 scripts/body/proof.py <scratch>/proof
```

Built with Blender 5.3 (Cycles on Metal) and Python 3 with numpy, scipy and Pillow. Steps 3 and 4 need a GPU.

## Conventions the app relies on

- glTF axes: **+Y up, feet at y = 0, metres, the figure faces +Z, anatomical left is +X**, centred on x = 0.
- `_BODY` vertex attribute: signed arm weight (left positive), signed leg weight, cloth flag, garment-edge flag. The shader uses the first two to keep heat on its own limb.
- Movement is posed for the figure's own left side; the right side is its mirror image. Angles are the measured ones: `pose.test.ts` holds the posed bones to them within 2 degrees and checks that each `move-<figure>.bin` belongs to its web model.
- `views.json`: `left`/`right` are the model x at the picture's left/right edge and `bottom`/`top` the model y at its bottom/top edge, so for both views
  `imageX = (x - left) / (right - left) * width` and `imageY = (top - y) / (top - bottom) * height`, with (0, 0) at the top-left corner.
  Front (seen from +Z): `left < right`, so anatomical left is on the picture's right. Back: `left > right`.
  `size` is the figure's own width and height.
- `anchors-<figure>.json`: `{region, side, position, normal, surface}` in the same axes; `surface` is `front`, `back` or `edge` (on the silhouette, visible in both views).
