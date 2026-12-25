/* Screen-space presentation geometry. API/source coordinates are never mutated. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TimeRadiationContourGaps=api;})(typeof window!=='undefined'?window:this,function(){
  'use strict';
  function path(points){const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));return {points,lengths,total:lengths[lengths.length-1]||0};}
  function at(p,s){s=Math.max(0,Math.min(p.total,s));let lo=1,hi=p.lengths.length-1;while(lo<hi){const m=(lo+hi)>>1;if(p.lengths[m]<s)lo=m+1;else hi=m;}const i=Math.max(1,lo),a=p.points[i-1],b=p.points[i]||a,den=(p.lengths[i]||0)-p.lengths[i-1],f=den?(s-p.lengths[i-1])/den:0;return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,index:i,f};}
  function slice(p,start,end){if(end-start<.01)return [];const a=at(p,start),b=at(p,end),out=[{x:a.x,y:a.y}];for(let i=a.index;i<p.points.length&&p.lengths[i]<end;i++)out.push({x:p.points[i].x,y:p.points[i].y});out.push({x:b.x,y:b.y});return out;}
  function split(p,gaps){const merged=[];for(const g of gaps.map(g=>[Math.max(0,g[0]),Math.min(p.total,g[1])]).filter(g=>g[1]>g[0]).sort((a,b)=>a[0]-b[0])){const last=merged[merged.length-1];if(last&&g[0]<=last[1])last[1]=Math.max(last[1],g[1]);else merged.push(g.slice());}const out=[];let cursor=0;for(const [start,end] of merged){const part=slice(p,cursor,start);if(part.length>=2)out.push(part);cursor=end;}const last=slice(p,cursor,p.total);if(last.length>=2)out.push(last);return out;}
  function distance(p,q){let best=Infinity;for(let i=1;i<p.points.length;i++){const a=p.points[i-1],b=p.points[i],dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy,f=den?Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy)/den)):0;best=Math.min(best,Math.hypot(q.x-a.x-dx*f,q.y-a.y-dy*f));}return best;}
  function placement(p,s,width,padding=4){const half=width/2+padding;if(s<half+8||p.total-s<half+8)return null;const a=at(p,s-half),b=at(p,s+half),c=at(p,s),chord=Math.hypot(b.x-a.x,b.y-a.y);if(chord/(2*half)<.96)return null;
    let angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;if(angle>90)angle-=180;if(angle< -90)angle+=180;
    // Reject tight bends: center must lie near the straight baseline through the gap.
    const deviation=Math.abs((b.x-a.x)*(a.y-c.y)-(a.x-c.x)*(b.y-a.y))/(chord||1);if(deviation>1.4)return null;
    return {point:c,angle,gap:[s-half,s+half],width};
  }
  return {path,at,slice,split,distance,placement};
});
