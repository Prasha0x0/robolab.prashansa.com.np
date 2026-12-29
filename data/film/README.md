# Camera and range observations in the film

The closing table shows three successive samples from one forward drive on the classic obstacle track. Four wooden crates from the simulator's object library surrounded the starting pose. The front crate centre was placed 1.65 m along the front sensor axis and the other three centres 0.90 m along their respective axes. The selected rectangle sampled the face of the front crate. The camera was set to 640 × 480, with an image and telemetry target of 4 Hz. The rover moved under the forward drive command. All distances describe simulated geometry.

[Full telemetry](telemetry.csv) retains all 8 source rows. [Film excerpt](data.csv) contains the three consecutive rows below, with their original 119 columns. The three excerpt rows have their image and patch files in this directory. The [complete drive](../recordings/tight-track.zip) pairs every exported row with its original camera image and depth file. Each depth file contains the acquisition pose, image identifier, observed sensor ranges, region and individual ray hits. The film rounds the four delivered ToF measurements to millimetres. Its depth count refers to the first displayed frame.

| Sample | Time (s) | Speed (m/s) | Front / left / right / back (m) | Valid depth hits | Evidence |
| ---: | ---: | ---: | --- | ---: | --- |
| 10 | 2.525 | 0.407865 | 1.033 / 0.618 / 0.653 / 0.994 | 100 | [RGB](images/obstacle_track_my92xp3o_1_img_000005.png) · [Depth](depth/frames/obstacle_track_my92xp3o_1_img_000005.png.json) |
| 11 | 2.79166667 | 0.407872 | 0.944 / 0.634 / 0.608 / 1.086 | 122 | [RGB](images/obstacle_track_my92xp3o_1_img_000006.png) · [Depth](depth/frames/obstacle_track_my92xp3o_1_img_000006.png.json) |
| 12 | 3.025 | 0.40787 | 0.826 / 0.626 / 0.623 / 1.207 | 140 | [RGB](images/obstacle_track_my92xp3o_1_img_000007.png) · [Depth](depth/frames/obstacle_track_my92xp3o_1_img_000007.png.json) |
