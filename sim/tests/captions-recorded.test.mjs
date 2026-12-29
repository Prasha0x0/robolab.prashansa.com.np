import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// V15.10.22: captions (one per image, with Q&A) and events are recorded and exported again, in both rooms
for(const f of ['track.js','main.js'])test(`${f} records a caption for each saved image and the events of each row`,()=>{const s=readFileSync(new URL('../src/'+f,import.meta.url),'utf8');
 assert.match(s,/if\(recOn\)\{rows\.push\(LIVE\);if\(nm\)lastImg=nm;record_language\(LIVE,nm\);stat\(\)\}/);
 assert.match(s,/function record_language\(row,nm\)\{try\{detect\(row\)\}catch\(e\)\{[^}]*\}if\(nm\)try\{annotate\(row,nm\)\}/);
 assert.match(s,/if\(recOn&&r\)\{const x=\+r\[6\],y=\+r\[7\];evts\.push\(/,'events are kept');
 assert.match(s,/language:\{recorded:true,/);assert.match(s,/v!=='ok'&&v!=='out_of_range'/,'out of range is a valid reading, not a missing one')});
