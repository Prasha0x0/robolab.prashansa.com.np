import {relativeDiagnosticPaths} from './vendor-paths.mjs';
import {cp,readFile,rm,stat,writeFile} from 'node:fs/promises';
await stat('../sim/dist/index.html');
await rm('dist/sim',{recursive:true,force:true});
await cp('../sim/dist','dist/sim',{recursive:true});
// The combined rules at the root are authoritative.
await rm('dist/sim/_headers',{force:true});

const vendor='dist/sim/vendor/rapier-0.21.0.mjs';
await writeFile(vendor,relativeDiagnosticPaths(await readFile(vendor,'utf8')));
