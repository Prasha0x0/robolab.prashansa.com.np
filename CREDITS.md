# Bundled visual assets

28 original furniture/prop models plus the rover: RoboLab, MIT (project LICENSE). Geometry source: src/visual-models.js and src/room-models.js. Previews render the actual GLBs.

PBR textures by Lennart Demes / ambientCG, CC0 1.0. Raw texture files may be redistributed. License: https://docs.ambientcg.com/license/

- Wood Floor 051 — https://ambientcg.com/a/WoodFloor051 — 1K JPG color, OpenGL normal and roughness maps; metalness where supplied.
- Painted Plaster 017 — https://ambientcg.com/a/PaintedPlaster017 — 1K JPG color, OpenGL normal and roughness maps; metalness where supplied.
- Fabric 030 — https://ambientcg.com/a/Fabric030 — 1K JPG color, OpenGL normal and roughness maps; metalness where supplied.
- Metal 032 — https://ambientcg.com/a/Metal032 — 1K JPG color, OpenGL normal and roughness maps; metalness where supplied.
- Tiles 107 — https://ambientcg.com/a/Tiles107 — 1K JPG color, OpenGL normal and roughness maps; metalness where supplied.
- Planks 023 A — https://ambientcg.com/a/Planks023A — 1K JPG color, OpenGL normal and roughness maps (materials/planks; garden-track planter boxes).
- Rust 008 — https://ambientcg.com/a/Rust008 — 1K JPG color, OpenGL normal and roughness maps (materials/corten; garden-track planter boxes).
- Concrete 034 — https://ambientcg.com/a/Concrete034 — 1K JPG color, OpenGL normal and roughness maps (materials/concrete; garden-track planter boxes; the concrete road slabs).
- Road surfaces (materials/road; Build → Track → Road surface), each 1K JPG color, OpenGL normal and roughness maps:
  Asphalt 010 (asphalt-fine) https://ambientcg.com/a/Asphalt010 · Asphalt 033 (asphalt-coarse) https://ambientcg.com/a/Asphalt033 ·
  Asphalt 026 C (asphalt-worn) https://ambientcg.com/a/Asphalt026C · Paving Stones 150 (cobble) https://ambientcg.com/a/PavingStones150 ·
  Paving Stones 126 A (flags) https://ambientcg.com/a/PavingStones126A · Paving Stones 114 (brick) https://ambientcg.com/a/PavingStones114 ·
  Gravel 022 (gravel) https://ambientcg.com/a/Gravel022 · Ground 067 (earth) https://ambientcg.com/a/Ground067 · Ground 109 (mud) https://ambientcg.com/a/Ground109.
  The roughness maps of asphalt-worn, brick, gravel, earth and flags are remapped to 0.6 to 1 (matte under the hall's bright windows).
- Garden benches (materials/bench; tap a bench), re-encoded 1K JPG color and OpenGL normal maps, 512 px roughness, where used metalness and opacity:
  Wood 063 (teak) https://ambientcg.com/a/Wood063 · Wood 026 (cedar) https://ambientcg.com/a/Wood026 · Wood 073 (patina, color only) https://ambientcg.com/a/Wood073 ·
  Wood 075 (slab) https://ambientcg.com/a/Wood075 · Bark 012 (bark) https://ambientcg.com/a/Bark012 · Metal 052 B (castiron) https://ambientcg.com/a/Metal052B ·
  Metal 027 (powder) https://ambientcg.com/a/Metal027 · Metal 009 (anodized) https://ambientcg.com/a/Metal009 · Sheet Metal 004 (perforated) https://ambientcg.com/a/SheetMetal004.
  The cast-iron patterns (scrollwork, lettering) are drawn by RoboLab and added to the Metal 052 B normals at run time.

Studio Small 09 HDRI by Poly Haven, CC0 1.0. https://polyhaven.com/a/studio_small_09 . License: https://polyhaven.com/license . Powered by Poly Haven (build-time API discovery only; no runtime API requests).

# Offline human assets

Models and authored animation: Innerscene, using MakeHuman / MPFB CC0 assets.
Source pages explicitly dedicate the downloaded assets to CC0 1.0.
License: https://creativecommons.org/publicdomain/zero/1.0/

RoboLab modifications: textures resized to 1K; matching Sam sit animation merged.
These are textured anatomical character meshes, not scans of real people or motion capture.
Source geometry, rig and skin weights are retained.

- sam: https://www.innerscene.com/tools/library/3d-parts/walk-carrying-phone-sam-3d-person-animated-241a2abe
- maya: https://www.innerscene.com/tools/library/3d-parts/walk-carrying-phone-maya-3d-person-animated-06ba936a
- researcher: https://www.innerscene.com/tools/library/3d-parts/laboratory-researcher-3d-person-healthcare-7a3ceb81

## Software and contributors

- three.js r128, MIT. See [three.js licence](sim/docs/THREE_LICENSE.txt).
- Rapier 3D, Apache-2.0. See [Rapier licence](sim/docs/RAPIER_LICENSE.txt).
- JSZip, used under MIT. See [JSZip licence](sim/docs/JSZIP_LICENSE.txt).
- RoboLab contributors: Prasha0x0, X79Hacker and benkyo-binit.

The bundled surface JPEGs have been resized for browser delivery. The sample camera views were recorded inside the simulator.

The landing film uses reduced colour and OpenGL normal maps from the simulator’s Asphalt 033 and Metal 032 sets on the road and rails. These photographs are by Lennart Demes (ambientCG, CC0). The crate uses RoboLab’s MIT-licensed oak panel from the garden obstacle box, rendered with the same five-board pattern and seed as the simulator. Colour maps are 320 px and photographed normals are 192 px.
