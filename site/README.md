# RoboLab site

The film, range lab and paper are static Astro pages. The complete output in `site/dist/` includes the simulator under `sim/`. Opening “Drive the robot” performs a full navigation. The landing page and simulator each load their own three.js version.

## Build locally

Use Node 26 for the site. From the repository root run:

```sh
npm --prefix sim ci
npm --prefix site ci
cd site
npx playwright install --with-deps chromium
npm run verify
npm run preview
```

The preview serves the combined production output. With an extracted source archive, set `BUILD_COMMIT` to the full source commit before building. The simulator also supports its own Node 24 workflow.

## Film and data

The seekable clock lives in `src/scene/timeline.mjs`. The circuit follows the garden preset. The casts against the simplified room and staged obstacle box are stored in `ranges.json`. The film unprojects two depth grids into room coordinates. The onboard grid uses the recorded lens intrinsics. A wider model camera supplies the surfaces hidden from the low lens. The viewer rises 34° and turns 39° about the box while both grids keep their original world positions. Colour follows depth along the onboard optical axis. The closing log uses the three consecutive measured rows in [the film recording](../data/film/). The track and apartment replays use [their original recordings](../data/sample/).

The smaller asphalt, timber and steel maps can be regenerated from the simulator assets with `node scripts/film-textures.mjs`. After a geometry change, run `node src/scene/bake.mjs` from this directory. Rebuild the compact wheel and chassis geometry with `node ../sim/tools/bake-film-rover.mjs`. Refresh fallback frames and the social image with `npm run stills`, then rebuild. Pause during the range chapter to drag the crate or move it with the labelled slider. The scene casts fresh rays through the adjusted geometry. Resuming playback restores the recorded film path. The lab computes the clipped ray intersections locally.

## Release output

The asset configuration is `site/wrangler.toml`. It names Worker `robolab` and the custom domain `robolab.prashansa.com.np`. Landing pages and simulator receive separate content security policies. The combined build turns upstream compiler home paths in the physics module’s diagnostic text into relative labels. The paper PDF, data download, font licences and build identity are generated at build time. From `site/`, `npx wrangler deploy --dry-run` validates packaging locally.

## Local review

Run `node scripts/integration.mjs` after building to check the combined server, simulator drive and export, phone controls, range lab and staged film transitions. Run `node scripts/check-simulator.mjs` for the full axe ruleset in all three rooms, the tool panels and the auxiliary simulator pages. The site workflow runs the route audits on desktop and mobile. To generate the desktop and phone film sheets and the page sheet, run `npm run sheet -- --out <directory>`. Add `--family` to capture the two public reference homepages alongside RoboLab.

Run `node scripts/check-story.mjs` to verify the replay, gallery and compact navigation. Run `node scripts/story-sheet.mjs` to capture twelve full-width views of the story at each screen size.
