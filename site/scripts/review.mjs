import {mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {parseArgs} from 'node:util';
import sharp from 'sharp';
import {withBrowser} from './preview.mjs';
const {values}=parseArgs({options:{out:{type:'string'},family:{type:'boolean'}}});
const out=resolve(values.out??'reports/review');
await mkdir(out,{recursive:true});
const shots=[
 [0,'The circuit'],[3.2,'Along the stripe'],[7.2,'Power on'],
 [10.5,'Four fans'],[13,'First return'],[14.5,'At the lens'],
 [16.55,'Depth rises'],[18.8,'Near and far'],[20.2,'Track camera'],
 [22.1,'One row'],[23.95,'Three samples'],[25.88,'The return']
];
const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
function lettering(w,h,content){return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+content+'</svg>');}
async function assemble(name,title,rows) {
  const width=Math.max(...rows.map(row=>row.reduce((n,t)=>n+t.w+16,0)-16))+64;
  const layers=[],pad=32;
  layers.push({input:lettering(width,96,'<text x="32" y="68" font-family="serif" font-size="48" fill="#142738">'+xml(title)+'</text>'),top:0,left:0});
  let top=104;
  for(const row of rows){
    let left=pad;
    for(const t of row){
      layers.push({input:await sharp(t.image).resize(t.w,t.h,{fit:t.fit??'fill',background:'#112536'}).png().toBuffer(),top,left});
      layers.push({input:lettering(t.w,44,'<text x="1" y="29" font-family="sans-serif" font-size="20" fill="#263f50">'+xml(t.label)+'</text>'),left,top:top+t.h});
      left+=t.w+16;
    }
    top+=Math.max(...row.map(t=>t.h))+56;
  }
  await sharp({create:{width,height:top+10,channels:3,background:'#f1eee5'}}).composite(layers).jpeg({quality:91,chromaSubsampling:'4:4:4'}).toFile(join(out,name));
}
await withBrowser(async(origin,browser)=>{
 const page=await browser.newPage({colorScheme:'light',deviceScaleFactor:1});
 await page.goto(origin+'/?film=0');await page.waitForFunction(()=>window.__film);
 for(const [device,width,height,tileWidth] of [['desktop',1152,720,480],['mobile',375,667,270]]){
   await page.setViewportSize({width,height});
   const rows=[];
   for(const [i,[t,name]] of shots.entries()){
     await page.evaluate(async t=>{await document.fonts.ready;await window.__film.seek(t);},t);
     if(await page.locator('#film').getAttribute('data-tier')!=='scene')throw Error('Live scene required');
     if(i%4===0)rows.push([]);
     rows.at(-1).push({image:await page.screenshot(),w:tileWidth,h:Math.round(tileWidth*height/width),label:t.toFixed(1)+' s   '+name});
   }
   await assemble('robolab-film-'+device+'.jpg','RoboLab   /   '+device,rows);
 }
 const plates=[];
 for(const [path,title] of [['/','Track film'],['/lab/','Range lab'],['/lab/#captures','Capture viewer'],['/paper/','Technical paper'],['/about/','Contributors'],['/sim/','Simulator'],['/404','Missing page']]){
   const pair=[];
   for(const mobile of [false,true]){
     await page.setViewportSize(mobile?{width:375,height:720}:{width:1152,height:720});
     await page.goto(origin+(path==='/'?'/?film=12.85':path));
     await page.evaluate(()=>document.fonts.ready);
     if(path==='/'){await page.waitForFunction(()=>window.__film);await page.evaluate(()=>window.__film.seek(12.85));}
     if(path==='/sim/')await page.waitForFunction(()=>!document.querySelector('#startup')&&document.querySelector('#bDrive')?.classList.contains('on'),{},{timeout:120000});
     pair.push({image:await page.screenshot({style:'#fpsChip { display: none !important; }'}),w:mobile?263:806,h:504,label:title+' · '+(mobile?'Phone':'Desktop')});
   }
   plates.push(pair);
 }
 await assemble('robolab-pages.jpg','RoboLab   /   Pages',plates);
 if(values.family){
   const tiles=[];
   // Fetch the two public reference origins using Node's system trust store.
   const refs=new Set(['dress.prashansa.com.np','cnn-cats-dogs.prashansa.com.np']);
   await page.route(url=>url.protocol==='https:' && refs.has(url.hostname),async route=>{
     const res=await fetch(route.request().url(),{signal:AbortSignal.timeout(30000)});
     const headers=Object.fromEntries(res.headers);
     delete headers['content-encoding'];delete headers['content-length'];
     await route.fulfill({status:res.status,headers,body:Buffer.from(await res.arrayBuffer())});
   });
   await page.setViewportSize({width:1280,height:800});
   for(const [url,label] of [[origin+'/?film=12.85','RoboLab'],['https://dress.prashansa.com.np/','Dress'],['https://cnn-cats-dogs.prashansa.com.np/','Cats and dogs']]){
     const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
     if(!response?.ok())throw Error('Reference unavailable: '+label);
     await page.locator('h1').first().waitFor({state:'attached'});
     await page.evaluate(()=>document.fonts.ready);
     if(label==='RoboLab'){await page.waitForFunction(()=>window.__film);await page.evaluate(()=>window.__film.seek(12.85));}
     else await page.waitForTimeout(1200);
     tiles.push({image:await page.screenshot(),w:640,h:400,label});
   }
   await assemble('robolab-family.jpg','First screens', [tiles]);
 }
 await page.close();
},['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);
