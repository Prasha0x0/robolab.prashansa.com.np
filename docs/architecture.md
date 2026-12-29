# From a key press to a recording

The entry page starts one room module. The track builds the road and terrain height map. The apartment adds a corridor, furniture and moving actors. Each room attaches a rover, cameras, controls and visual studio to a three.js scene. Startup prepares materials, builds the collision world and schedules the render loop. Stock actors have articulated geometry available immediately. Detailed human models load when selected in the studio or showroom.

**Motion.** Arrow keys set a requested speed and yaw rate. The drive model in `sim/src/dynamics.js` advances motor, tyre and body state in fixed simulation steps. Rapier handles physical contacts through `prop-physics.js`. The room loop updates actors and cameras, runs scheduled sensor and recording work, then renders the selected views. Render rate and sample rate are independent.

**Range sensors.** Each of the four sensors casts a fan from its body mount against scene geometry. The recorded configuration takes nine rays across 25 degrees and limits the reported range to 0.03–2 m. The ToF model is modelled on the VL53L0X. The recording includes acquisition and delivery times, status and capped geometric truth alongside the modelled reading. Its configured noise sigma is 0.005 m. See the actual settings in `data/sample/metadata.json`.

**Depth tool.** The robot camera defines the projection for the RGB image. A frozen scene snapshot, camera calibration and selected surface region define the rays sampled by the depth tool. Patch and outline capture track their source frame and simulation time. A surface behind an occluder cannot supply a visible target reading. Exported alignment flags and status fields identify the capture conditions.

**Recording.** The room appends rows at the requested interval and schedules images against simulation time. Camera capture renders into a target before encoding pixels. The recorder joins camera names, frame IDs, labels and optional depth products. The export module checks sample/image consistency, packages files with JSZip and verifies the finished ZIP. IndexedDB retains the latest download for recovery.
