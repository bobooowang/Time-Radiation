(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TimeRadiationTransitRenderer=api;})(typeof window!=='undefined'?window:this,function(){
  'use strict';
  const num=v=>String(Math.round(v*1000)/1000);
  function tangent(before,p,after){
    const dx=after.x-before.x,dy=after.y-before.y,length=Math.hypot(dx,dy);
    const a=Math.hypot(p.x-before.x,p.y-before.y),b=Math.hypot(after.x-p.x,after.y-p.y);
    const size=Math.min(4,.2*(a&&b?Math.min(a,b):a||b));
    return length?{x:dx/length*size,y:dy/length*size}:{x:0,y:0};
  }
  // Every source vertex is an on-curve knot. Bound the display handles to 4px
  // so smoothing cannot make wide detours or move shared station anchors.
  function path(parts){
    let result='';
    for(const raw of parts){
      const pts=raw.filter((p,i)=>!i||p.x!==raw[i-1].x||p.y!==raw[i-1].y);if(!pts.length)continue;
      const ts=pts.map((p,i)=>tangent(pts[Math.max(0,i-1)],p,pts[Math.min(pts.length-1,i+1)]));
      result+='M'+num(pts[0].x)+' '+num(pts[0].y);
      for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],ta=ts[i-1],tb=ts[i];result+='C'+num(a.x+ta.x)+' '+num(a.y+ta.y)+' '+num(b.x-tb.x)+' '+num(b.y-tb.y)+' '+num(b.x)+' '+num(b.y);}
    }
    return result||'M0 0';
  }
  function create(L){
    const Renderer=L.SVG.extend({_updatePoly(layer){this._setPath(layer,path(layer._parts));}});
    const Polyline=L.Polyline.extend({
      _projectLatlngs(latlngs,result,bounds){
        if(!latlngs.length)return;
        if(latlngs[0] instanceof L.LatLng){
          const origin=this._map.getPixelOrigin();
          const points=latlngs.map(ll=>{const p=this._map.project(ll,this._map.getZoom()).subtract(origin);bounds.extend(p);return p;});result.push(points);
        }else for(const part of latlngs)this._projectLatlngs(part,result,bounds);
      }
    });
    return {Renderer,Polyline};
  }
  return {path,tangent,create};
});
