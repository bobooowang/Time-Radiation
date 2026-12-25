'use strict';
// The binary blocks contain the same directed CSR edges and grid access costs as v27.
function unpack(buffer) {
  const length=new DataView(buffer).getUint32(0,true);
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
  const types={'<i4':Int32Array,'<f4':Float32Array,'<f8':Float64Array};
  for (const [key,[type,start,n]] of Object.entries(meta.arrays))
    meta[key]=new types[type](buffer,Math.ceil((4+length)/8)*8+start,n);
  return meta;
}

function nearest(base,lng,lat) {
  const x=(lng-117.2)*base.kx, y=(lat-base.lat0)*base.ky;
  const best=[];
  let max=Infinity;
  for(let i=0;i<base.ids.length;i++){
    const dx=base.x[i]-x,dy=base.y[i]-y,d2=dx*dx+dy*dy;
    if(d2>=max)continue;
    let j=best.length;
    while(j && best[j-1].d2>d2){best[j]=best[j-1];j--;}
    best[j]={node:base.ids[i],d2,dx,dy};
    if(best.length>=16){best.length=16;max=best[15].d2;}
  }
  const snap=Math.sqrt(best[0].d2);
  const radius=Math.min(300,snap+Math.min(snap*.5,base.cell*Math.cos(lat*Math.PI/180)/2));
  const entries=new Map();
  for(const {node,d2,dx,dy} of best){
    if(entries.size && Math.sqrt(d2)>radius)break;
    const key=(Math.round(Math.atan2(dy,dx)*2/Math.PI)+4)%4;
    if(!entries.has(key))entries.set(key,[node,Math.sqrt(d2)/base.walk]);
  }
  return {entries,snap};
}

// One slot per vertex. An indexed heap supports decrease-key without garbage per edge.
function route({ptr,to,cost},entries){
  const n=ptr.length-1,dist=new Float64Array(n).fill(Infinity);
  const heap=new Int32Array(n+1),pos=new Int32Array(n);
  let size=0;
  function offer(v,d){
    if(d>=dist[v] || d>120)return;
    dist[v]=d;
    let i=pos[v]||++size;
    while(i>1 && d<dist[heap[i>>1]]){
      heap[i]=heap[i>>1];pos[heap[i]]=i;i>>=1;
    }
    heap[i]=v;pos[v]=i;
  }
  for(const [v,d] of entries.values())offer(v,d);
  while(size){
    const v=heap[1],last=heap[size--],dv=dist[v];
    pos[v]=0;
    if(size){
      let i=1;
      while(i*2<=size){
        let j=2*i;
        if(j<size && dist[heap[j+1]]<dist[heap[j]])j++;
        if(dist[last]<=dist[heap[j]])break;
        heap[i]=heap[j];pos[heap[i]]=i;i=j;
      }
      heap[i]=last;pos[last]=i;
    }
    for(let k=ptr[v];k<ptr[v+1];k++)offer(to[k],dv+cost[k]);
  }
  return dist;
}

function smooth(values,w,h){
  const tmp=new Float64Array(values.length),out=new Float64Array(values.length);
  const weights=Array.from({length:7},(_,i)=>Math.exp(-.5*((i-3)/.8)**2));
  const norm=weights.reduce((a,b)=>a+b);
  function reflect(i,n){return i<0?-1-i:i>=n?2*n-1-i:i;}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let sum=0;
    for(let k=-3;k<=3;k++)sum+=weights[k+3]*values[reflect(y+k,h)*w+x];
    tmp[y*w+x]=sum/norm;
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let sum=0;
    for(let k=-3;k<=3;k++)sum+=weights[k+3]*tmp[y*w+reflect(x+k,w)];
    out[y*w+x]=sum/norm;
  }
  return out;
}

function compute(base,graph,lng,lat){
  const {entries,snap}=nearest(base,lng,lat);
  const {nx,ny,x0,y0,R,cell,walk,nodes,dist}=base;
  const {overhead,layers}=graph;
  const costs=route(graph,entries);
  const raw=new Float64Array(nx*ny);
  for(let i=0;i<raw.length;i++){
    let t=Infinity;
    for(let j=3*i;j<3*i+3;j++){
      const node=nodes[j];
      if(node<0)continue;
      let d=costs[node];
      if(layers.length===2)d=Math.min(d,costs[node+layers[1]]);
      t=Math.min(t,d+Math.fround(dist[j]/walk));
    }
    raw[i]=t+overhead<=120?t+overhead:160;
  }
  // Protect the walking connection to the actual destination before AND after smoothing.
  const rad=lat*Math.PI/180, x=(R*(lng*Math.PI/180)-x0)/cell-.5;
  const y=(R*Math.asinh(Math.tan(rad))-y0)/cell-.5;
  function localWalk(field){
    if(snap>1000 || x<-.5 || y<-.5 || x>=nx-.5 || y>=ny-.5)return;
    for(let j=Math.max(0,Math.floor(y)-1);j<Math.min(ny,Math.floor(y)+3);j++)
      for(let i=Math.max(0,Math.floor(x)-1);i<Math.min(nx,Math.floor(x)+3);i++){
        const k=j*nx+i,d=Math.hypot(i-x,j-y);
        if(d<=Math.SQRT2 && nodes[3*k]>=0)
          field[k]=Math.min(field[k],d*cell*Math.cos(rad)/walk+overhead);
      }
  }
  localWalk(raw);
  const field=smooth(raw,nx,ny);
  localWalk(field);
  const bytes=new Uint8ClampedArray(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw[i]>120?255:raw[i];
  const grid={nx,ny,x0,y0,cell,bytes,local_walk:snap<=1000?{lat,lng,speed:walk,overhead}:null};
  return {field,grid,snap};
}

