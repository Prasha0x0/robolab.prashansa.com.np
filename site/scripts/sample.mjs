import {cp,rm,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const Zip=createRequire(new URL('../../sim/package.json',import.meta.url))('jszip');
const root=new URL('../../data/sample/',import.meta.url);
await mkdir('public/data',{recursive:true});
// Replace the generated excerpt as a unit when a recording changes.
await rm('public/data/sample',{recursive:true,force:true});
await cp(root,'public/data/sample',{recursive:true});
const zip=new Zip();
for(const file of ['README.md','metadata.json','index.json','depth.json','apartment-depth.json','data.csv',...(await readdir(new URL('images/',root))).sort().map(f=>'images/'+f)]) {
  zip.file(file,await readFile(new URL(file,root)),{date:new Date('2026-01-01T00:00:00Z'),createFolders:false});
}
await writeFile('public/data/sample.zip',await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
await cp('../CREDITS.md','public/credits.txt');
