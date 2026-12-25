'use strict';
// All calculations use projected metres. Intersections share the visible rings.
function signedArea(r){
  let area=0;
  const x=r[0][0],y=r[0][1];
  for(let i=1;i<r.length;i++)
    area+=(r[i-1][0]-x)*(r[i][1]-y)-(r[i][0]-x)*(r[i-1][1]-y);
  return area/2;
}
function contains(r,[x,y]){
  let inside=false;
  for(let i=1;i<r.length;i++){
    const [a,b]=r[i-1],[c,d]=r[i];
    if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
function simplify(r){
  if(r.length<=4)return r;
  const keep=new Uint8Array(r.length),stack=[0,r.length-1];
  keep[0]=keep[r.length-1]=1;
  while(stack.length){
    const j=stack.pop(),i=stack.pop(),[x,y]=r[i],dx=r[j][0]-x,dy=r[j][1]-y;
    const len=dx*dx+dy*dy;
    let max=30*30,at=-1;
    for(let k=i+1;k<j;k++){
      const u=r[k][0]-x,v=r[k][1]-y,t=len?Math.max(0,Math.min(1,(u*dx+v*dy)/len)):0;
      const d=(u-t*dx)**2+(v-t*dy)**2;
      if(d>max){at=k;max=d;}
    }
    if(at>=0){keep[at]=1;stack.push(i,at,at,j);}
  }
  const result=r.filter((_,i)=>keep[i]);
  // A ring has no privileged starting vertex. Check the closing chord as well.
  if(result.length>4){
    const [x,y]=result.at(-2),dx=result[1][0]-x,dy=result[1][1]-y;
    const u=result[0][0]-x,v=result[0][1]-y;
    const t=Math.max(0,Math.min(1,(u*dx+v*dy)/(dx*dx+dy*dy)));
    if((u-t*dx)**2+(v-t*dy)**2<=30*30){
      result.shift();result[result.length-1]=result[0];
    }
  }
  return result.length>=4 && signedArea(result)*signedArea(r)>0?result:r;
}

// Marching squares. Direct each edge with the reachable region on its left.
// The extra row and column on each side close rings at the grid boundary.
function contours(field,{nx,ny,x0,y0,cell}){
  const w=nx+2,h=ny+2,f=new Float64Array(w*h).fill(Infinity);
  for(let j=0;j<ny;j++)f.set(field.subarray(j*nx,(j+1)*nx),(j+1)*w+1);
  const buckets=Array.from({length:25},()=>[]);
  for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){
    const k=y*w+x,a=f[k],b=f[k+1],c=f[k+w+1],d=f[k+w];
    const lo=Math.max(1,Math.ceil(Math.min(a,b,c,d)/5));
    const hi=Math.min(25,Math.ceil(Math.max(a,b,c,d)/5));
    for(let i=lo;i<hi;i++)buckets[i].push(k);
  }
  const areas=new Map(),next=new Int32Array(2*w*h).fill(-1);
  for(let level=1;level<=24;level++){
    const t=5*level,starts=[];
    for(const k of buckets[level]){
      const a=f[k],b=f[k+1],c=f[k+w+1],d=f[k+w];
      const values=[a,b,c,d],edge=[2*k,2*k+3,2*(k+w),2*k+1];
      const saddle=(a<=t)===(c<=t) && (b<=t)===(d<=t);
      for(let j=0;j<4;j++){
        if(values[j]>t || values[(j+1)%4]<=t)continue;
        let e=(j+1)%4;
        if(saddle)e=(a+b+c+d<=4*t)?e:(j+3)%4;
        else while(values[(e+1)%4]>t)e=(e+1)%4;
        next[edge[j]]=edge[e];
        starts.push(edge[j]);
      }
    }
    const outer=[],holes=[];
    for(const start of starts){
      if(next[start]<0)continue;
      const r=[];
      let p=start;
      do{
        const v=p%2,k=p>>1,a=f[k],b=f[k+(v?w:1)];
        const u=!Number.isFinite(a)?1:!Number.isFinite(b)?0:(t-a)/(b-a);
        const x=x0+(k%w-.5+(v?0:u))*cell,y=y0+(Math.floor(k/w)-.5+(v?u:0))*cell;
        if(!r.length || r.at(-1)[0]!==x || r.at(-1)[1]!==y)r.push([x,y]);
        const previous=p;p=next[p];next[previous]=-1;
        if(p<0)throw Error('等时线闭合失败');
      }while(p!==start);
      r.push(r[0]);
      const area=signedArea(r);
      if(area>0)outer.push({area,ring:r,holes:[]});
      else if(area<0)holes.push(r);
    }
    outer.sort((a,b)=>a.area-b.area);
    for(const hole of holes){
      const container=outer.find(o=>contains(o.ring,hole[0]));
      if(container)container.holes.push(hole);
    }
    areas.set(t,outer.map(o=>[simplify(o.ring),...o.holes.map(simplify)]));
  }
  return areas;
}
function geographic(ring){
  const factor=180/Math.PI;
  return ring.map(([x,y])=>[Math.round(x/6378137*factor*1e7)/1e7,
    Math.round(Math.atan(Math.sinh(y/6378137))*factor*1e7)/1e7]);
}
function asLines(areas){
  const features=[];
  for(const [t,polys] of areas)if(polys.length)features.push({
    type:'Feature',properties:{t,major:t%15===0},
    geometry:{type:'MultiLineString',coordinates:polys.flat().map(geographic)}
  });
  return {type:'FeatureCollection',features};
}
function common(regions) {
  let polygons=[];
  if(regions.every(r=>r.length)){
    try{polygons=polygonClipping.intersection(...regions);}
    catch(error){
      // Avoid numerical degeneracy where separate rings share nearly identical vertices.
      const rounded=regions.map(m=>m.map(p=>p.map(r=>r.map(xy=>xy.map(v=>Math.round(v*100)/100)))));
      polygons=polygonClipping.intersection(...rounded);
    }
  }
  const m2=polygons.flat().reduce((s,r)=>s+signedArea(r),0);
  const area_km2=Math.round(m2*Math.cos(39.1*Math.PI/180)**2/1e5)/10;
  return {type:'Feature',properties:{area_km2},geometry:{type:'MultiPolygon',coordinates:polygons.map(p=>p.map(geographic))}};
}

