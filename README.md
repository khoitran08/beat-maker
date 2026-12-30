# Beat Maker
Play it here: https://khoitran08.github.io/beat-maker/

Browser beat maker: channel rack, piano roll, playlist, mixer. No build step. Open index.html, or serve the folder.
- js/sounds.js: drum synthesis and synth presets
- js/project.js: project format, loading checks, undo, starter songs
- js/engine.js: audio graph, voices, sequencer clock
- js/export.js: offline render, WAV, MP3, stems, zip
- js/grid.js: piano roll and playlist; js/views.js: rack, sound panel, mixer; js/widgets.js: knobs, menus; js/main.js: startup, shortcuts, files
- audio/piano: Salamander Grand Piano by Alexander Holm (CC BY 3.0, creativecommons.org/licenses/by/3.0), trimmed and compressed. Loaded with fetch, so serve the folder rather than opening the file directly.
- audio/guitar-*: from tonejs-instruments by Nicholaus P. Brosowsky (samples CC BY 3.0), trimmed and compressed.
- js/lame.min.js: lamejs 1.2.1 (LGPL), the MP3 encoder

## Run it
Serve this folder and open the page in a browser, for example `python3 -m http.server 8123`, then go to http://localhost:8123.

## Beats
beats/ holds Night creature as an MP3 and as a project file. Open the project file from the File menu.

## Tests
tests/ holds Playwright checks that expect the app at http://localhost:8123. `node tests/ui.js` covers the main controls and `node tests/full.js` covers the 88-key piano roll. tests/lib.js, fit.js and others load Playwright from `/opt/node-tools/node_modules/playwright`, so change that path to match your machine.

See CREDITS.md for the authors and licences of the recordings and the MP3 encoder.
