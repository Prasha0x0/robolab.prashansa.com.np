RoboLab outline viewer

1. Extract this ZIP (right-click > Extract All). Keep the 3 files together in the same folder.
2. Double-click outline-viewer.html (Chrome or Edge).
3. Click "Open recording ZIP" and choose the ZIP that RoboLab exports (Record -> stop -> Export).
   The recording must have been made with the new RoboLab and with a region selected in the Depth tool.
   If you unzipped the export, click "Open recording folder" instead.
4. Pick an image on the left. You see your image with the dashed outline on top.

New: View > "Original image + patches (cm values)"
   Draws the app's 16 x 16 patch grid on the recorded image, with the patch number and its depth in cm
   (2 decimals), taken from depth/image-patches.csv. "Patch value" chooses distance from the camera
   centre or forward / Z depth. "Save image + patches (PNG)" saves what you see.
   "Original image + patches (cm values) + outline" draws the patches and the dashed outline together.

New: View > "Original image + dots (sample & trail)"
   Draws the dots on the recorded image, each in its own colour, from depth/image-dots.csv.
   Sample dots (put by you with Depth > Sample dots) are the bigger ones; trail dots (dropped under the
   front wheels by Depth > Trail run) are the smaller ones. The info panel on the left lists the sample dots
   (surface, distance, state) and how many trail dots are on the left and right wheel.
   "Dots shown" chooses: Visible only / Visible + hidden behind something (drawn fainter) / Everything inside
   the picture (also dots beyond the depth range, fainter). The "sample dots" and "trail dots" boxes switch
   each kind on or off. "Save image + dots (PNG)" saves what you see.
   depth/image-dots.csv is written when images are recorded while at least one dot is inside the picture
   (RoboLab r47 or newer). It lists only dots inside each picture; the Depth panel's "Download CSV" buttons
   give every dot.
