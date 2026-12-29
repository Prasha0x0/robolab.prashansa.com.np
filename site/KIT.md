# Film captures

The project uses the capture changes from site kit revision `9564c06`. The player puts the canvas, range label, depth scale and sample ledger inside `.film-art`. Each call to `seek(seconds)` sets the scene and the labels for that instant. The capture script screenshots this element after the draw. Set `film.capture` to change the selector.

Run `npm run stills` for the chapter images, social image and lens study. Rebuild before running `npm run card -- --out DIR`. The portrait stills use a 480 × 896 viewport. Chapter captures include the instruments. The player uses matching background captures for the range, depth and recording chapters so their labels and rows fit the current viewport and follow the clock. Use `node scripts/shoot.mjs --compact` for the compact page sheet.
