'use strict';
const commute=(()=>{
  let worker,sequence=0;
  const waiting=new Map();
  function call(kind,payload){
    if(!worker){
      worker=new Worker('engine/worker.js');
      worker.onmessage=({data:{id,result,error}})=>{
        const req=waiting.get(id);
        waiting.delete(id);
        if(req)error?req.reject(Error(error)):req.resolve(result);
      };
      worker.onerror=()=>{
        for(const pending of waiting.values())pending.reject(Error('通勤计算组件未能启动'));
        waiting.clear();
        worker.terminate();
        worker=null;
      };
    }
    const id=++sequence;
    return new Promise((resolve,reject)=>{
      waiting.set(id,{resolve,reject});
      worker.postMessage({id,kind,...payload});
    });
  }
  return {
    release(member){worker?.postMessage({kind:'release',member});},
    iso(member,lng,lat,mode){return call('iso',{member,lng,lat,mode});},
    common(members){return call('common',{members});}
  };
})();

