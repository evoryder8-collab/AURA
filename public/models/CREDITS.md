# Credits: the AURA figures

Applies to `public/models/body-*.glb`, `public/models/move-*.bin`, every picture in `public/body/`, and `anchors-*.json` and `joints-*.json` in `src/features/body/`.

## Source

- **Asset:** `GEO-body_female_realistic` and `GEO-body_male_realistic` from the Human Base Meshes bundle, version 1.4.1.
- **Author:** Blender Studio.
- **Licence:** CC0 1.0 Universal (public domain dedication), as stated in the asset metadata: <https://creativecommons.org/publicdomain/zero/1.0/>.
- **Downloaded from:** <https://download.blender.org/demo/asset-bundles/human-base-meshes/> (sha256 `811f43accbb31a88266d932f8f5563b2d13586fca0ba2693aad1f5fe582b3515`).

CC0 requires no attribution and imposes no share-alike terms, so these derived files can be used, modified and redistributed in the public web app and the PDF report. The credit is given as a courtesy.

## What was changed

Built by `scripts/body/` (see its README):

- Pose: standing straight, arms close to the body with the hands hanging loose beside the thighs, legs slightly apart, eyes closed.
- Shape: the sculpted muscle relief is raised so it reads at phone size; eyeballs and eye sockets are removed.
- Added: fitted shorts for both, a racer-back sports top for the female figure, hair, brows and lash line.
- Web model: decimated, with normals and occlusion baked from the sculpt.
- Movement: a skeleton of 55 joints with weights, and settled shapes and shade for the five measured movements.

## Kept for one release

`public/models/aura-body.glb`, `public/body/front.png`, `back.png`, `front-thumb.webp`, `back-thumb.webp` and `views.json` are the earlier figure (MakeHuman base mesh, MakeHuman team, CC0 1.0). Nothing in this version uses them. A browser that still runs the earlier version from its cache asks for them until it updates. Delete them, and this section, with the release after this one.
