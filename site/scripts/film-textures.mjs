// Small local derivatives of the simulator's photographed material sets.
import sharp from 'sharp';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const source=new URL('../../sim/public/visual/materials/',import.meta.url);
const output=new URL('../src/scene/surfaces/',import.meta.url);
for(const [name,folder] of [['asphalt','road/asphalt-coarse'],['steel','metal']]) {
  for(const channel of ['color','normal']) {
    const input=fileURLToPath(new URL(folder+'/'+channel+'.jpg',source));
    const dest=fileURLToPath(new URL(name+'-'+channel+'.webp',output));
    const size=channel==='color'?320:192;
    await sharp(input).resize(size,size).webp({quality:channel==='color'?84:90}).toFile(dest);
  }
}

// The obstacle box paints its oak panels on canvas in the simulator.
const woodSource=await readFile(new URL('../../sim/src/crate-wood.js',import.meta.url));
const browser=await chromium.launch();
try{
  const page=await browser.newPage();
  const png=await page.evaluate(async source=>{
    const {paintCratePanel,CRATE_WOOD,mulberry32}=await import(source);
    const rows=5,seed='crateA'.length;
    return paintCratePanel(CRATE_WOOD.oak,rows,mulberry32(seed*61+rows*13)).toDataURL('image/png').split(',')[1];
  },'data:text/javascript;base64,'+woodSource.toString('base64'));
  await sharp(Buffer.from(png,'base64')).resize(320,320).webp({quality:84}).toFile(fileURLToPath(new URL('wood-color.webp',output)));
}finally{await browser.close();}
