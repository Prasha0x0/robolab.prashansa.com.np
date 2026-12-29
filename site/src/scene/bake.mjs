// Run with the site's Node version and dependencies so the casts and player
// use the same geometry implementation.
import {writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {bake} from './casts.mjs';
const {ranges,survey}=bake();
await writeFile(new URL('lift.bin',import.meta.url),gzipSync(Buffer.from(survey.buffer),{level:9}));
await writeFile(new URL('ranges.json',import.meta.url),JSON.stringify(ranges)+'\n');
