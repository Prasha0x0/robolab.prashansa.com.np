![Simulated rover camera on the obstacle track](data/sample/images/obstacle_track_my8ziztq_1_img_000000.jpg)

# RoboLab

[Live site](https://robolab.prashansa.com.np) · [Simulator](https://robolab.prashansa.com.np/sim/) · [All projects](https://wia.prashansa.com.np) · [Portfolio](https://prashansa.com.np)

Drive a four-wheel rover around the painted obstacle track, through the apartment or past the lunch queue in the school canteen. Record a camera frame and its sensor readings together, then inspect the ZIP on your own computer. The [sample recording](data/sample/) pairs 29 camera frames with their 119-column rows and measured depth regions. The rover moved 1.510 m on the track and 1.268 m in the apartment between the first and last saved views. In the first apartment frame, 167 rays hit the selected crate at a median range of 1.346 m.

The film uses [three consecutive observations](data/film/) from a separate moving track drive. Across samples 10–12, the front range decreased from 1.033 m to 0.826 m. All four sensors returned a distance in each row.

## Run the simulator

Use Node.js 24 and npm. From this directory:

```sh
cd sim
npm ci
npm run dev
```

Open the local address printed by Vite at **/sim/**. The arrow keys drive and turn. Use **Drive** to switch back to path following, or choose another room from the menu. In the [school canteen](https://robolab.prashansa.com.np/sim/?environment=canteen), watch the front range as people cross the aisle. On small screens use the arrow pad and open **Panels** for settings. Desktop works best for editing the scene and inspecting depth.

In **Settings**, choose the camera resolution, capture interval and recording label. The operator starts as `visitor`. Press **Record**, drive, then press **Export**. The ZIP includes telemetry, camera images, metadata and integrity checks. A download link stays available after packaging.

## Reproduce the checks

From `sim/`:

```sh
npm test
uv run --with pillow python -m unittest discover -s tests -p 'test_*.py'
uv run python -m unittest discover -s tools -p 'test_*.py'
npm run build
npx playwright install --with-deps chromium
npm run smoke
```

The smoke test uses Chromium’s software WebGL renderer and checks keyboard and touch driving plus a ten-second export in each room. Software rendering starts with low graphics and smaller JPEG camera frames. Open **Panels** for the studio and live preview. The capture settings let you choose a different resolution, format and interval.

To compare room speeds, serve the production build with `npm run preview -- --port 4173`. In another terminal in `sim/`, run `node checks/room-speed.mjs`. It opens each room three times at noon in a fresh browser context. It reports the median time until driving is ready and counts scene draws over eight seconds. The low software preset caps scene draws at 15 per second.

The [release measurements](docs/measurements.md) cover the original r74 build and the first public release. The [architecture](docs/architecture.md) follows a command through the drive model, sensors and recording. The simulator uses three.js r128 and Rapier. Distances, noise and motor currents are simulated. The recording does not establish agreement with hardware. The CAD inspector identifies the six unavailable source meshes for the driven rover.

## Credits and citation

Contributors: [Prasha0x0](https://github.com/Prasha0x0), [X79Hacker](https://github.com/X79Hacker) and [benkyo-binit](https://github.com/benkyo-binit). Code and the simulated telemetry use the [MIT licence](LICENSE). The camera views render bundled assets with their own notices. See [credits](CREDITS.md) and [citation metadata](CITATION.cff).

## Explore the site

The [site build guide](site/README.md) covers the opening film, interactive range lab, three-page paper and combined static output.
