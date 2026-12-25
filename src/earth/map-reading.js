(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TimeRadiationMapReading=api;})(typeof window!=='undefined'?window:this,function(){
  'use strict';
  // Leading + trailing updates: movement never postpones an existing deadline.
  function follower(fn,interval=70,clock={now:()=>performance.now(),set:(fn,delay)=>setTimeout(fn,delay),clear:id=>clearTimeout(id)}){
    let timer=null,last=-Infinity,pending=null;
    function flush(){timer=null;if(pending===null)return;const value=pending;pending=null;last=clock.now();fn(value);}
    return {
      push(value){pending=value;const wait=interval-(clock.now()-last);if(wait<=0){if(timer!==null)clock.clear(timer);flush();}else if(timer===null)timer=clock.set(flush,wait);},
      cancel(){if(timer!==null)clock.clear(timer);timer=null;pending=null;last=-Infinity;}
    };
  }
  return {follower};
});
