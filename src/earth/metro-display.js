(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TimeRadiationMetroDisplay=api;})(typeof window!=='undefined'?window:this,function(){
  'use strict';
  function normalizeRefs(values,valid){const allowed=new Set(valid.map(String));return [...new Set((values||[]).map(String).map(s=>s.trim()).filter(s=>allowed.has(s)))].sort();}
  function stationKind(refs){return refs.length>1?'transfer':'ordinary';}
  function luminance(hex){const cs=hex.replace('#','').match(/../g).map(h=>parseInt(h,16)/255);return cs.map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);}
  function textColor(hex){const b=luminance(hex),d=luminance('#26343B');return (b+.05)/(d+.05)>(1.05)/(b+.05)?'#26343B':'#FFFFFF';}
  function badgeWidth(ref){return /^\d$/.test(ref)?18:/^\d\d$/.test(ref)?20:ref.length<=2?24:Math.max(28,ref.length*11+8);}
  function shown(globalVisible,memberVisible){return !!globalVisible&&memberVisible!==false;}
  function labelTier(z){return z<=10?{font:10.5,level:'important'}:z<=12?{font:11,level:'transfer'}:z<=14?{font:z===13?11.5:12,level:'transfer'}:z===15?{font:12.5,level:'transfer'}:{font:Math.min(14,13+(z-16)*.5),level:'all'};}
  function nameEligible(s,z,important){const tier=labelTier(z);return tier.level==='important'?important.includes(s.name):tier.level==='transfer'?s.transfer:true;}
  function intersects(a,b,pad=0){return a.x<b.x+b.w+pad&&a.x+a.w+pad>b.x&&a.y<b.y+b.h+pad&&a.y+a.h+pad>b.y;}
  function placeName(p,w,h,size,occupied,obstacles,all){
    const trials=[];
    for(const gap of [8,20,36,56,80,110]){
      trials.push({x:p.x+gap,y:p.y-h/2,w,h},{x:p.x-gap-w,y:p.y-h/2,w,h},{x:p.x-w/2,y:p.y-gap-h,w,h},{x:p.x-w/2,y:p.y+gap,w,h});
    }
    const inside=r=>r.x>=4&&r.y>=4&&r.x+r.w<=size.x-4&&r.y+r.h<=size.y-4;
    const candidates=trials.filter(inside);const clear=candidates.find(r=>![...occupied,...obstacles].some(o=>intersects(r,o,3)));
    if(clear)return clear;if(!all)return null;
    // At detailed zoom never discard a station name due to density; use the
    // least obstructed position and an anchored leader. Text remains complete.
    if(!candidates.length)candidates.push({x:Math.max(4,Math.min(size.x-w-4,p.x+8)),y:Math.max(4,Math.min(size.y-h-4,p.y-h/2)),w,h});
    const score=r=>occupied.reduce((n,o)=>n+(intersects(r,o,3)?10:0),0)+obstacles.reduce((n,o)=>n+(intersects(r,o,3)?100:0),0)+Math.hypot(r.x+w/2-p.x,r.y+h/2-p.y)*.001;
    return candidates.sort((a,b)=>score(a)-score(b))[0];
  }
  return {normalizeRefs,stationKind,luminance,textColor,badgeWidth,shown,labelTier,nameEligible,intersects,placeName};
});
