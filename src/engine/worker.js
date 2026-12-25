'use strict';
importScripts('../vendor/polygon-clipping.js','routing.js','contours.js');

const blocks=new Map(),results=new Map(),latest=new Map();
async function loadBlock(name){
  const response=await fetch(name+'.bin');
  if(!response.ok)throw Error('无法加载通勤路网');
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  return unpack(await new Response(stream).arrayBuffer());
}
function block(name){
  if(blocks.has(name)){
    const pending=blocks.get(name);
    blocks.delete(name);
    blocks.set(name,pending);
    return pending;
  }
  const pending=loadBlock(name).catch(err=>{
    if(blocks.get(name)===pending)blocks.delete(name);
    throw err;
  });
  blocks.set(name,pending);
  if(blocks.size>5)blocks.delete(blocks.keys().next().value);
  return pending;
}

onmessage=async({data})=>{
  const {id,kind,member,lng,lat,mode,members}=data;
  try{
    if(kind==='release'){results.delete(latest.get(member));latest.delete(member);return;}
    if(kind==='common'){
      const regions=members.map(m=>results.get(m.id)?.get(m.limit));
      if(regions.some(r=>!r))throw Error('expired');
      postMessage({id,result:common(regions)});
      return;
    }
    latest.set(member,id);
    const [base,graph]=await Promise.all([block(mode==='drive'?'car':'foot'),block(mode)]);
    if(latest.get(member)!==id){postMessage({id,error:'superseded'});return;}
    const {field,grid,snap}=compute(base,graph,lng,lat);
    const areas=contours(field,grid);
    results.set(id,areas);
    // Keep one current result per member even during a long drag of a different pin.
    for(const k of results.keys())if(![...latest.values()].includes(k))results.delete(k);
    const result={id,mode,grid,snap_m:Math.round(snap),contours:asLines(areas)};
    postMessage({id,result},[grid.bytes.buffer]);
  }catch(e){postMessage({id,error:e.message});}
};

