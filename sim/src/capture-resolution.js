// V15.10.22 r39: custom capture resolution. The presets stay; "Custom size…" lets the person type any width × height (64 to 7680 px per side).
// While Custom is selected the option's value is kept as "WIDTHxHEIGHT", so everything that reads the dropdown (depth tool, patch grid) keeps working.
export function initResolution({select,CAP,maxSide=()=>7680,storageKey='rsw_res'}){
 const MIN=64,custom=document.createElement('option');
 custom.value='custom';custom.textContent='Custom size…';select.append(custom);
 const box=document.createElement('div');box.className='grid2 res-custom';box.hidden=true;
 box.innerHTML='<label>Width · px<input type="number" min="64" max="7680" step="1" inputmode="numeric" data-res="w"></label><label>Height · px<input type="number" min="64" max="7680" step="1" inputmode="numeric" data-res="h"></label>';
 select.closest('label').after(box);
 const W=box.querySelector('[data-res=w]'),H=box.querySelector('[data-res=h]');
 const clamp=v=>Math.max(MIN,Math.min(maxSide(),Math.round(Number(v))||MIN));
 const save=v=>{try{localStorage.setItem(storageKey,v)}catch(e){}};
 const useCustom=(w,h)=>{w=clamp(w);h=clamp(h);W.value=w;H.value=h;W.max=H.max=maxSide();custom.value=w+'x'+h;custom.selected=true;box.hidden=false;CAP.w=w;CAP.h=h;save(w+'x'+h)};
 select.onchange=()=>{const o=select.selectedOptions[0];if(o===custom){useCustom(CAP.w,CAP.h);return}box.hidden=true;const[a,b]=o.value.split('x');CAP.w=+a;CAP.h=+b;save(o.value)};
 W.onchange=H.onchange=()=>useCustom(W.value,H.value);
 let saved=null;try{saved=localStorage.getItem(storageKey)}catch(e){}
 if(saved){const preset=[...select.options].find(o=>o!==custom&&o.value===saved);if(preset){select.value=saved;const[a,b]=saved.split('x');CAP.w=+a;CAP.h=+b}else if(/^\d+x\d+$/.test(saved)){const[a,b]=saved.split('x');useCustom(a,b)}}
}
