# Moving rover recording

RoboLab r74 recorded these 640 × 480 JPEGs and their telemetry in two separate drives, one on the classic obstacle track and one in the apartment. The track run begins just before the bank of four speed bumps. A checked rectangle in the lower camera field samples the surfaces ahead of the wheels. In the apartment a wooden crate was placed in the path of the rover and selected as a second region. The RGB files are the original recorder output.

| Room | Included RGB / source rows | First and last frame times | Net displacement |
| --- | ---: | --- | ---: |
| Track | 17 / 21 | 0.250–4.092 s | 1.510 m |
| Apartment | 12 / 38 | 0.250–3.850 s | 1.268 m |

[Telemetry](data.csv) retains the 119 source columns and the original field values. This excerpt includes image-linked moving rows with a completed depth measurement. Frame IDs and simulation times retain gaps in the source recording. The simulator aims for five samples and five pictures per simulation second. Use the actual timestamps for playback.

| Columns | How to read them |
| --- | --- |
| Capture | Frame and run IDs, sample number, simulation time in seconds, operator, RGB path and dimensions |
| Motion and power | Position in metres, heading in degrees, wheel RPM, PWM, motor current, battery voltage and charge |
| Estimated state | Encoder ticks, wheel odometry, IMU accelerations and angular rates |
| ToF | Four ranges in metres, validity and status per channel, acquisition and delivery times |
| Scene | Person and cart positions, door opening, clock and lighting |
| Ground truth | Simulator pose, velocity and geometric ranges in the fields beginning with `gt_` |
| Diagnostics | Wheel loads, slip, tip risk, frame indices and RGB/depth alignment flags |

[Metadata](metadata.json) records the camera, rover and range model. [Depth](depth.json) contains the first row’s frozen camera matrices, region outline, patch measurements and individual hits. `valid_samples` is a count. Blank ToF readings retain their recorded status. Auxiliary paths in CSV rows refer to the full simulator export. [Apartment depth](apartment-depth.json) holds the first apartment capture, with 167 valid crate samples and 144 samples from the lower camera field. [Frame index](index.json) lists the measured counts and median ranges for each checked region throughout both runs.

The site’s sample ZIP contains the CSV, RGB files, metadata the frame index and the first full depth frame from each room.

All scenes and people are simulated. The sample uses the project MIT licence. Rendered asset attribution is in [CREDITS.md](../../CREDITS.md).
