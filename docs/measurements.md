# Release measurements

These figures are from the first public release. Later commits made the start of the simulator lighter. The table was not measured again. The CI smoke run of commit `983ac95` reported 6,228,969 resource bytes at the obstacle track start.

The source baseline used a clean install of r74, its supplied asset restoration step, the unmodified Node suite and the Vite production build. Node 24.24.0 reported 608 tests, 607 passing. The only failure was the office chair caster floor-contact and leg-continuity check. The baseline build succeeded.

The release widens the two chair treads and adds the central yoke between axle and swivel. The original continuity test passes. The updated chair is also present in the downloadable model. All 609 Node tests, eight Python geometry and asset tests, and three Python controller tests passed locally.

| Measurement | r74 | Release |
| --- | ---: | ---: |
| Production output, sum of file lengths | 84,573,351 B | 49,317,587 B |
| Largest production file | 7,435,652 B | 7,435,652 B |
| Obstacle track startup resources | 38.50 MB | 8.45 MB |
| Apartment startup resources | 38.25 MB | 8.21 MB |

MB means one million bytes. The first release totals include the track, apartment and auxiliary pages. Surface JPEGs now fit within 512 × 512 pixels. Materials retain their source attribution and updated content hashes. The main page and both physics workers import one pinned Rapier module.

Startup figures are a cold Chromium observation on loopback using software WebGL. The baseline served uncompressed files and measured completed document resources once the room was interactive. The release summed decoded document resource lengths when manual drive became ready. This measure excludes protocol overhead, worker-internal transfers and later optional downloads. Desktop track used a 1000 × 660 viewport. Release apartment used 375 × 667. No detailed human GLB was requested before drive. These are single-run observations and timing depends on the renderer.

The production smoke opened the track, held a drive key until the reported position changed, recorded and exported a ZIP, checked its CRCs, manifest, operator label, telemetry and RGB image presence, and drove the apartment using the on-screen controls. Both pages used the simulator CSP and software WebGL. The mobile page fit its viewport.

## Recorded drives

The [frame index](../data/sample/index.json) links 17 track views and 12 apartment views to the [telemetry](../data/sample/data.csv). First-to-last displacement was 1.510 m and 1.268 m, respectively. Each included frame has a measured region. The first track view has 96 returns from the lower camera field with a median ray range of 0.471 m. In the first apartment view, 167 returns hit the selected crate. Both exports flagged invalid ToF readings. The replay keeps their status alongside the available distances.

The film uses [three consecutive observations](../data/film/) from a separate moving track drive. Across samples 10–12, the front range decreased from 1.033 m to 0.826 m. All four sensors returned a distance in each row.
