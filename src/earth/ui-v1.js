/* 时距 · 天津 v27 浏览器计算版 */
(async function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const all = s => [...document.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  document.body.dataset.isoRequests='0';document.body.dataset.commonRequests='0';
  const json = async u => {const r=await fetch(u); if(!r.ok) throw Error('请求失败 '+r.status); const x=await r.json(); if(x.error) throw Error(x.error); return x;};
  const load = k => {try{return JSON.parse(localStorage.getItem(k) ?? localStorage.getItem(k.replace('time_radiation_', 'shiju_')));}catch{return null;}};
  const save = (k,v) => {try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
  const mobile = () => false; // Desktop-only; no bottom sheet.
  const debounce = (f,ms) => {let t;return (...a)=>{clearTimeout(t);t=setTimeout(()=>f(...a),ms);};};
  const R=6378137, merc=(lat,lng)=>[lng*Math.PI/180*R,Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))*R];
  const C=await json('earth/ui-config.json?v=20261225-v27');
  Object.entries(C.tokens).forEach(([k,v])=>document.documentElement.style.setProperty('--sj-'+k,v));
  const commonBlock=$('.common-block');
  commonBlock.style.setProperty('--common-outline',C.commonFill.outlineColor);
  commonBlock.style.setProperty('--common-fill',C.commonFill.fillColor);
  C.heat.stops.forEach((v,i)=>document.documentElement.style.setProperty('--sj-heat-'+i*25,v));
  const prefs=load('time_radiation_tianjin_v27_preferences')||{};
  const facilityKeys=['metro','bus','公服','商业','教育','公园','communities'];
  // New default applies only if there is no saved preference.
  const M=window.TimeRadiationMetroDisplay;const G=window.TimeRadiationContourGaps; const measure=document.createElement('canvas').getContext('2d');measure.font='500 '+C.labels.fontSize+'px '+getComputedStyle(document.body).fontFamily;
  const S={dests:[],modes:[],meta:null,bins:{},metric:['rent','price','yield'].includes(prefs.metric)?prefs.metric:'rent',heatVisible:prefs.heatVisible!==false,opacity:Math.max(C.heat.minOpacity,Math.min(C.heat.maxOpacity,prefs.opacity??C.heat.opacity)),common:false,commonToken:0,picking:null,probe:null,locked:false,showDests:true,pois:[],coms:[],stations:[],places:[],layers:{},enabled:new Set(),selectedAux:null,facilitiesVisible:prefs.facilitiesVisible!==false,facilityChoices:new Set(Array.isArray(prefs.facilityLayers)?prefs.facilityLayers.filter(k=>facilityKeys.includes(k)):['metro']),loadingLayers:{}};
  const titles={rent:'整租租金',price:'二手房价',yield:'租金回报率'};
  const persist=()=>save('time_radiation_tianjin_v27_destinations',S.dests.map(({id,slot,name,place,lat,lng,mode,limit,visible})=>({id,slot,name,place,lat,lng,mode,limit,visible})));
  const persistPrefs=()=>save('time_radiation_tianjin_v27_preferences',{metric:S.metric,heatVisible:S.heatVisible,opacity:S.opacity,facilitiesVisible:S.facilitiesVisible,facilityLayers:[...S.facilityChoices]});
  const memberColor=d=>C.members[d.slot];
  const contourColor=d=>S.heatVisible?C.heatContrast.contourColors[d.slot]:memberColor(d);
  const contourOpacity=(d,t)=>{const kind=lineKind(d,t);return S.heatVisible?C.heatContrast[kind+'Opacity']:C.lines[kind].opacity;};
  const letter=d=>'ABC'[d.slot];
  const map=L.map('map',{zoomControl:false,minZoom:8,maxZoom:18,preferCanvas:true,maxBounds:L.latLngBounds([[38.1,116.1],[40.7,118.7]]),maxBoundsViscosity:.7,zoomAnimation:!matchMedia('(prefers-reduced-motion:reduce)').matches});
  L.control.zoom({position:'topright'}).addTo(map); L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);map.attributionControl.setPrefix(false);
  [['heat',350],['aux',380],['contour',420],['common',400],['metroStations',405],['metroBadges',440],['stationNames',455],['labels',460],['pins',470]].forEach(([p,z])=>{map.createPane(p).style.zIndex=z;});
  ['heat','labels','stationNames'].forEach(p=>map.getPane(p).style.pointerEvents='none');
  const renderers={};['aux'].forEach(p=>renderers[p]=L.canvas({pane:p,padding:.35}));renderers.common=L.svg({pane:'common',padding:.35});renderers.contour=L.svg({pane:'contour',padding:.35});const lineRenderer=L.svg({pane:'aux',padding:.35});const Transit=window.TimeRadiationTransitRenderer.create(L);const metroRenderer=new Transit.Renderer({pane:'aux',padding:.35});
  // Same tile URLs, bounds, zooms and default opacity as the retained original-color page.
  L.tileLayer(C.tiles.url,{minZoom:8,maxZoom:18,maxNativeZoom:14,bounds:L.latLngBounds(C.tiles.city),attribution:'底图 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> 贡献者 · 本地自绘'}).addTo(map);
  L.tileLayer(C.tiles.url,{minZoom:15,maxZoom:18,maxNativeZoom:15,bounds:L.latLngBounds(C.tiles.core)}).addTo(map);
  map.fitBounds([[38.62,116.78],[40.18,118.0]]);
  const metroBadges=L.layerGroup().addTo(map);let badgePoints=[];const labels=L.layerGroup().addTo(map), auxPoints=L.layerGroup().addTo(map), stationLabels=L.layerGroup().addTo(map);
  let heat,commonLayer,labelPoints=[],ignoreMapClickUntil=0;let gapPlans=new Map(),mapMoving=false;
  const norm=(k,v)=>{const q=C.heat.metrics?.[k];if(q){if(v<=q.values[0])return 0;for(let i=1;i<q.values.length;i++)if(v<=q.values[i])return q.positions[i-1]+(v-q.values[i-1])/(q.values[i]-q.values[i-1])*(q.positions[i]-q.positions[i-1]);return 1;}const m=S.meta[k];return Math.max(0,Math.min(1,m.log?(Math.log(v)-Math.log(m.lo))/(Math.log(m.hi)-Math.log(m.lo)):(v-m.lo)/(m.hi-m.lo)));};
  function heatValue(k,lat,lng){const m=S.meta,b=S.bins[k];if(!m||!b)return null;const p=merc(lat,lng),c=Math.floor((p[0]-m.merc_origin_nw[0])/m.cell_merc_m),r=Math.floor((m.merc_origin_nw[1]-p[1])/m.cell_merc_m);if(c<0||r<0||c>=m.nx||r>=m.ny)return null;const v=b[r*m.nx+c];return v?v/m[k].scale:null;}
  function minutes(d,lat,lng){
    if(!d.res||!d.grid)return null;
    const g=d.res.grid,p=merc(lat,lng),x=Math.floor((p[0]-g.x0)/g.cell),y=Math.floor((p[1]-g.y0)/g.cell);
    if(x<0||y<0||x>=g.nx||y>=g.ny)return null;
    const v=d.grid[y*g.nx+x],walk=g.local_walk;
    if(v===255)return null;
    if(walk){
      const origin=merc(walk.lat,walk.lng),distance=Math.hypot(p[0]-origin[0],p[1]-origin[1]);
      if(distance<=Math.SQRT2*g.cell){
        const rate=Math.cos(walk.lat*Math.PI/180)/walk.speed;
        const centerDistance=Math.hypot(g.x0+(x+.5)*g.cell-origin[0],g.y0+(y+.5)*g.cell-origin[1]);
        const direct=Math.round(distance*rate+walk.overhead);
        // 若格心采用了短途步行，按实际指针位置重新计时，避免整格显示 0 分钟。
        return v<Math.round(centerDistance*rate+walk.overhead)?Math.min(v,direct):direct;
      }
    }
    return v;
  }
  const format=(k,v)=>v==null?'暂无数据':k==='price'?Math.round(v).toLocaleString('zh-CN'):v.toFixed(k==='rent'?1:2);
  function updateHeat(){
    if(!S.meta)return;
    if(heat)map.removeLayer(heat);
    heat=L.imageOverlay(C.heat.assetDir+'/heat_'+S.metric+'.png?v='+C.version,S.meta.bounds,{pane:'heat',opacity:S.opacity,interactive:false});
    if(S.heatVisible)heat.addTo(map);
    all('[data-metric]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.metric===S.metric));
    $('#heat-visible').checked=S.heatVisible;$('#opacity').min=C.heat.minOpacity*100;$('#opacity').max=C.heat.maxOpacity*100;$('#opacity').value=Math.round(S.opacity*100);$('#opacity-value').textContent=Math.round(S.opacity*100)+'%';
    $('#legend').hidden=!S.heatVisible;$('#legend-title').textContent=titles[S.metric];$('#legend-unit').textContent=S.meta[S.metric].unit;
    $('#legend-ramp').style.background='linear-gradient(to right,'+(C.heat.metrics?.[S.metric]?.stops||C.heat.stops).map((c,i)=>c+' '+C.heat.positions[i]*100+'%').join(',')+')';$('#legend-ramp').style.opacity=S.opacity;
    const q=C.heat.metrics?.[S.metric];const ticks=q?[0,3,7,10].map(i=>q.values[Math.round(i*(q.values.length-1)/10)]):S.meta[S.metric].ticks;const ids=q?ticks.map((_,i)=>i):[...new Set([0,Math.round((ticks.length-1)/3),Math.round((ticks.length-1)*2/3),ticks.length-1])];
    $('#legend-ticks').innerHTML=ids.map(i=>'<span style="left:'+norm(S.metric,ticks[i])*100+'%">'+ticks[i].toLocaleString('zh-CN',{maximumFractionDigits:S.metric==='price'?0:S.metric==='rent'?1:2})+'</span>').join('');
    renderDistricts();renderProbe();persistPrefs();$('#map').dataset.heatContrast=S.heatVisible?'grayscale':'member';requestAnimationFrame(drawLabels);
  }
  function newMember(o={}){
    if(S.dests.length>=3)return null;
    const slot=S.dests.length;
    const d={id:(typeof o.id==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(o.id)?o.id:crypto.randomUUID()),slot,name:o.name||['我','伴侣','家人'][slot],place:o.place||'',lat:o.lat??null,lng:o.lng??null,mode:S.modes.some(m=>m.id===o.mode)?o.mode:'metro',limit:Math.max(C.time.min,Math.min(C.time.max,Math.round((o.limit||45)/5)*5)),visible:o.visible!==false,token:0,res:null,grid:null,busy:false,error:null};
    S.dests.push(d);persist();renderMembers();if(d.lat!=null){updatePin(d);compute(d);}return d;
  }
  function toggleMemberVisibility(d){
    if(d.lat==null){
      if(S.picking===d){
        endPick();
        drawLabels();
      }else{
        startPick(d);
      }
    }else{
      d.visible=!d.visible;
      if(S.picking===d)endPick();
      persist();
      renderMembers();
      updatePin(d);
      drawLabels();
    }
    all('.member').find(n=>n.dataset.id===d.id)?.querySelector('.identity')?.focus();
  }
  function memberVisibilityButton(d){
    const enabled=d.lat==null?S.picking===d:d.visible;
    const memberLetter=letter(d);
    const action=d.lat==null
      ? (enabled?'取消':'开始')+'为成员 '+memberLetter+' 选点'
      : (enabled?'隐藏':'显示')+'成员 '+memberLetter+' 的通勤范围';
    return `<button class="identity" type="button" aria-label="${action}" title="${action}" aria-pressed="${enabled}">${memberLetter}</button>`;
  }
  function renderMembers(){
    $('#members').innerHTML=S.dests.length?S.dests.map(d=>`<article class="member" data-id="${d.id}" data-slot="${d.slot}" data-visible="${d.visible}" data-token="${d.token}" data-applied-token="${d.appliedToken??''}" data-result-id="${d.res?.id??''}" style="--member:${memberColor(d)}"><div class="member-head">${memberVisibilityButton(d)}<input class="member-name" aria-label="成员 ${letter(d)} 姓名" maxlength="24" value="${esc(d.name)}"><div class="member-actions"><button class="member-remove" type="button" aria-label="删除成员 ${letter(d)} 的目的地" title="删除此目的地"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div></div><div class="member-body" id="member-body-${d.id}"><button class="member-place member-pick" type="button" aria-label="为成员 ${letter(d)} 在地图选点" aria-pressed="${S.picking===d}" title="${d.place?'在地图上重新选择目的地':'在地图上选择目的地'}">${esc(d.place||'在地图选点')}</button><div class="member-params"><select class="member-mode" aria-label="成员 ${letter(d)} 出行方式">${S.modes.map(m=>`<option value="${m.id}" ${m.id===d.mode?'selected':''}>${esc(m.name)}</option>`).join('')}</select><div class="limit-row"><label for="limit-${d.id}">最长单程</label><span class="limit-number"><input id="limit-${d.id}" class="limit-input" aria-label="成员 ${letter(d)} 最长单程分钟" type="number" min="${C.time.min}" max="${C.time.max}" step="5" value="${d.limit}">分钟</span></div><input class="limit-range" aria-label="成员 ${letter(d)} 通勤上限滑杆" type="range" min="${C.time.min}" max="${C.time.max}" step="5" value="${d.limit}"></div></div><p class="member-status hint ${d.error?'error':''}" role="status">${d.busy?'正在更新通勤范围…':d.error?esc(d.error)+' <button class="text small retry">重试</button>':''}</p></article>`).join(''):'<p class="muted">添加公司或学校，查看通勤边界。</p>';
    $('#add-member').disabled=S.dests.length>=3;$('#add-member').textContent=S.dests.length>=3?'已添加 3 个目的地':S.dests.length===1?'＋ 添加第二个目的地':S.dests.length===2?'＋ 添加第三个目的地':'＋ 添加目的地';
    all('.member').forEach(el=>{
      const d=S.dests.find(x=>x.id===el.dataset.id);
      el.querySelector('.identity').onclick=()=>toggleMemberVisibility(d);
      el.querySelector('.member-pick').onclick=()=>startPick(d);
      el.querySelector('.member-remove').onclick=()=>{
        const index=S.dests.indexOf(d);removeMember(d);
        const next=all('.member')[Math.min(index,S.dests.length-1)];
        (next?.querySelector('.member-remove')||$('#add-member')).focus();
      };
      el.querySelector('.member-name').onchange=e=>{d.name=e.target.value.trim()||letter(d);persist();renderProbe();updateSummary();};
      el.querySelector('.member-mode').onchange=e=>{d.mode=e.target.value;persist();if(d.lat!=null)compute(d);};
      const num=el.querySelector('.limit-input'),range=el.querySelector('.limit-range');
      const change=v=>{if(!Number.isFinite(v)||v<C.time.min||v>C.time.max||v%5){num.setCustomValidity('请输入 10–120 内的 5 分钟倍数');num.reportValidity();return false;}num.setCustomValidity('');d.limit=v;num.value=v;range.value=v;persist();drawMember(d);drawLabels();markCommonUpdating();updateCommonSoon();renderProbe();updateSummary();return true;};
      num.oninput=()=>num.setCustomValidity('');num.onchange=()=>change(Number(num.value));num.onkeydown=e=>{if(e.key==='Enter'){change(Number(num.value));num.blur();}};
      range.oninput=()=>change(Number(range.value));const retry=el.querySelector('.retry');if(retry)retry.onclick=()=>compute(d);
    });
    updateCommonControl();updateSummary();
  }
  function removeMember(d){
    commute.release(d.id);
    d.token++;
    clearTimeout(d.dragTimer);
    if(d.dragging)ignoreMapClickUntil=0;
    d.dragging=false;
    if(d.layer)map.removeLayer(d.layer);
    if(d.pin)map.removeLayer(d.pin);
    S.dests=S.dests.filter(member=>member!==d);
    S.dests.forEach((member,slot)=>{member.slot=slot;});
    if(S.picking===d)endPick();
    else if(S.picking)updatePickPrompt();
    persist();
    renderMembers();
    if(d.lat!=null)clearCommon();
    updateCommon();
    redraw();
    renderProbe();
  }
  function queueDragUpdate(d,location){
    d.dragTarget=location;
    if(d.dragTimer||d.dragComputing)return;
    const delay=Math.max(0,350-(performance.now()-(d.lastDragRequest??-Infinity)));
    d.dragTimer=setTimeout(async()=>{
      d.dragTimer=null;
      if(!d.dragging||!S.dests.includes(d))return;
      const target=d.dragTarget;
      d.dragTarget=null;
      d.dragComputing=true;
      d.lastDragRequest=performance.now();
      try{await compute(d,target);}
      finally{
        d.dragComputing=false;
        if(d.dragging&&d.dragTarget)queueDragUpdate(d,d.dragTarget);
      }
    },delay);
  }
  function updatePin(d){
    if(d.dragging)return;
    if(d.pin)map.removeLayer(d.pin);if(d.lat==null)return;
    d.pin=L.marker([d.lat,d.lng],{pane:'pins',draggable:true,autoPan:false,title:letter(d)+' · '+d.name+' · '+d.place,alt:letter(d)+' 的目的地',icon:L.divIcon({className:'destination-icon',html:`<span class="pin " style="--member:${memberColor(d)}">${letter(d)}</span>`,iconSize:[44,44],iconAnchor:[22,22]}),bubblingMouseEvents:false});
    const pin=d.pin;
    pin.on('add',()=>{const el=pin.getElement();if(el){el.dataset.member=letter(d);el.dataset.lat=d.lat;el.dataset.lng=d.lng;el.dataset.draggable='true';}});
    pin.on('click',()=>{if(Date.now()>=ignoreMapClickUntil)probeAt(d.lat,d.lng,true,d.place);});
    pin.on('dragstart',()=>{
      endPick();
      d.dragging=true;
      ignoreMapClickUntil=Infinity;
      markCommonUpdating();
      pin.getElement()?.classList.add('dragging');
    });
    pin.on('drag',()=>queueDragUpdate(d,pin.getLatLng()));
    pin.on('dragend',()=>{
      const {lat,lng}=pin.getLatLng();
      d.dragging=false;
      clearTimeout(d.dragTimer);
      d.dragTimer=null;
      d.dragTarget=null;
      ignoreMapClickUntil=Date.now()+350;
      setLocation(d,lat,lng);
    });
    if(M.shown(S.showDests,d.visible))pin.addTo(map);
  }
  async function compute(d,{lat,lng}=d){
    if(lat==null||lng==null)return;
    const token=++d.token;
    d.busy=true;
    d.error=null;
    markCommonUpdating();
    renderMembers();
    renderProbe();
    try{
      document.body.dataset.isoRequests++;
      const result=await commute.iso(d.id,lng,lat,d.mode);
      if(token!==d.token||!S.dests.includes(d))return;
      d.grid=result.grid.bytes;
      d.res=result;
      d.appliedToken=token;
      d.busy=false;
      renderMembers();
      drawLabels();
      renderProbe();
      await updateCommon();
    }catch(e){
      if(token!==d.token||!S.dests.includes(d))return;
      d.busy=false;
      d.error='通勤计算失败，请重试。';
      renderMembers();
      renderProbe();
      updateCommon();
    }
  }
  function visibleTime(d,t){const z=map.getZoom();return t<=d.limit&&(z<=10?t===d.limit:z<=12?t===d.limit||t%15===0:true);}
  function lineKind(d,t){return t===d.limit?'limit':t%15===0?'major':'ordinary';}
  function shownFeatures(d){return d.res&&M.shown(S.showDests,d.visible)?d.res.contours.features.filter(f=>visibleTime(d,+f.properties.t)):[];}
  function drawMember(d){
    if(d.layer){map.removeLayer(d.layer);d.layer=null;}if(!d.res||!M.shown(S.showDests,d.visible))return;
    const features=shownFeatures(d).map(f=>{
      const t=+f.properties.t,coordinates=[];
      f.geometry.coordinates.forEach((line,i)=>{
        const plan=gapPlans.get(d.id+':'+t+':'+i);
        if(!plan){coordinates.push(line);return;}
        // Clip only the displayed line near the label; leave the API geometry intact.
        for(const part of G.split(plan.path,plan.gaps))coordinates.push(part.map(p=>{const ll=map.containerPointToLatLng([p.x,p.y]);return [ll.lng,ll.lat];}));
      });
      return {type:'Feature',properties:f.properties,geometry:{type:'MultiLineString',coordinates}};
    });
    d.layer=L.geoJSON({type:'FeatureCollection',features},{
      renderer:renderers.contour,interactive:false,smoothFactor:0,
      onEachFeature:(feature,layer)=>{
        layer._projectLatlngs=Transit.Polyline.prototype._projectLatlngs;
        layer.on('add',()=>{
          const el=layer.getElement();
          if(!el)return;
          el.dataset.contourMember=letter(d);
          el.dataset.contourMinute=feature.properties.t;
        });
      },
      style:feature=>{
        const minutes=+feature.properties.t;
        const base=C.lines[lineKind(d,minutes)];
        return {color:contourColor(d),weight:S.heatVisible?Math.max(1,base.weight):base.weight,
          opacity:contourOpacity(d,minutes),fill:false,lineCap:'round',lineJoin:'round'};
      }
    }).addTo(map);
  }
  function redraw(){S.dests.forEach(updatePin);drawLabels();refreshAuxPoints();}

  function removeCommonLayer(){
    if(commonLayer)map.removeLayer(commonLayer);
    commonLayer=null;
  }
  function clearCommon(){
    S.commonToken++;
    removeCommonLayer();
    $('#common-status').textContent='';
  }
  function markCommonUpdating(){
    S.commonToken++;
    if(!S.common)return;
    $('#common-status').textContent=commonLayer?'正在更新共同范围，暂显示上次结果…':'正在计算共同范围…';
  }
  function commonVisualStyle(feature){
    const c=C.commonFill;
    const pair=feature.properties.commonPair;
    const style={color:c.outlineColor,weight:c.outlineWeight,opacity:c.outlineOpacity,fill:true,fillColor:c.fillColor,fillOpacity:c.fillOpacity,fillRule:'evenodd',dashArray:c.outlineDashArray,lineCap:'round',lineJoin:'round'};
    return pair?{...style,...C.commonPairs[pair]}:style;
  }
  function commonGeometryPresent(r){return !!r?.geometry?.coordinates?.length;}
  // Empty member cards do not participate; configured destinations must all be ready.
  function commonMembers(){return S.dests.filter(d=>Number.isFinite(d.lat)&&Number.isFinite(d.lng));}
  function updateCommonControl(){
    const ds=commonMembers(),failed=ds.filter(d=>d.error),pending=ds.filter(d=>!d.res||d.busy);
    const ready=ds.length>=2&&!failed.length&&!pending.length;
    $('#common').disabled=!S.showDests||ds.length<2||(!ready&&!S.common);
    const reason=!S.showDests?'打开通勤目的地图层后可用'
      : ds.length<2?'至少为两位成员设置目的地后可用'
      : failed.length?failed.map(letter).join('、')+' 的通勤计算失败，请在成员卡片中重试'
      : pending.length?'正在等待 '+pending.map(letter).join('、')+' 的通勤数据':'';
    $('#common-help').textContent=reason;
    $('#common').closest('label').title=reason;
    return ready&&S.showDests;
  }
  function fetchCommon(members){
    document.body.dataset.commonRequests++;
    return commute.common(members);
  }
  function drawCommonFeatures(features){
    commonLayer=L.geoJSON({type:'FeatureCollection',features},{
      renderer:renderers.common,interactive:false,smoothFactor:0,style:commonVisualStyle,
      onEachFeature:(feature,layer)=>{
        // Match the contours at shared edges and newly introduced intersection vertices.
        layer._projectLatlngs=Transit.Polyline.prototype._projectLatlngs;
        layer.on('add',()=>{
          const el=layer.getElement();
          if(!el)return;
          if(feature.properties.commonPair)el.dataset.commonPair=feature.properties.commonPair;
          el.dataset.commonFill=feature.properties.commonPair||C.commonFill.preset;
          el.dataset.commonParts=feature.geometry.coordinates.length;
          el.dataset.commonHoles=feature.geometry.coordinates.reduce((n,polygon)=>n+polygon.length-1,0);
        });
      }
    }).addTo(map);
  }
  async function updateCommon(){
    const ds=commonMembers();
    if(!S.common||!S.showDests||ds.length<2){
      S.common=false;
      $('#common').checked=false;
      clearCommon();
      updateCommonControl();
      return;
    }
    markCommonUpdating();
    if(!updateCommonControl()){
      if(ds.some(d=>d.error))$('#common-status').textContent=commonLayer?'更新失败，暂显示上次结果。':'等待重试后更新共同范围。';
      return;
    }
    const token=S.commonToken;
    const members=ds.map(d=>({id:d.res.id,limit:d.limit}));
    try{
      const intersection=await fetchCommon(members);
      if(token!==S.commonToken||!S.common)return;
      let pairs=[];
      if(members.length===3&&!commonGeometryPresent(intersection)){
        pairs=await Promise.all([['AB',1],['AC',2]].map(async ([commonPair,index])=>{
          const feature=await fetchCommon([members[0],members[index]]);
          return {...feature,properties:{...feature.properties,commonPair}};
        }));
        if(token!==S.commonToken||!S.common)return;
      }
      const features=(pairs.length?pairs:[intersection]).filter(commonGeometryPresent);
      removeCommonLayer();
      if(features.length)drawCommonFeatures(features);
      $('#common-status').textContent='';
    }catch(e){
      if(token!==S.commonToken)return;
      if(e.message==='expired'){
        ds.forEach(d=>compute(d,d.dragging?d.pin.getLatLng():d));
      }else{
        $('#common-status').textContent=commonLayer?'共同范围更新失败，暂显示上次结果。':'共同范围暂时不可用，可重新勾选后重试。';
      }
    }
  }
  const updateCommonSoon=debounce(updateCommon,180);
  function blocked(p,w=76,h=22){
    const s=map.getSize();if(p.x<w/2+12||p.y<24||p.x>s.x-w/2-12||p.y>s.y-24)return true;
    const mr=$('#map').getBoundingClientRect();const px=p.x+mr.left,py=p.y+mr.top;
    if(['#legend','#probe','#pickbar','#sidebar','.leaflet-control-zoom','.leaflet-control-attribution','.leaflet-control-scale'].some(sel=>{const el=$(sel);if(!el||el.hidden||getComputedStyle(el).display==='none')return false;const r=el.getBoundingClientRect();return px+w/2+8>r.left&&px-w/2-8<r.right&&py+h/2+8>r.top&&py-h/2-8<r.bottom;}))return true;
    if(S.dests.some(d=>d.lat!=null&&M.shown(S.showDests,d.visible)&&p.distanceTo(map.latLngToContainerPoint([d.lat,d.lng]))<48))return true;
    return S.probe&&p.distanceTo(map.latLngToContainerPoint([S.probe.lat,S.probe.lng]))<40;
  }
  function drawLabels(){
    labels.clearLayers();labelPoints=[];gapPlans=new Map();
    if(!S.showDests){S.dests.forEach(drawMember);refreshMetroBadges();refreshStationLabels();$('#map').dataset.contourLabels=0;$('#map').dataset.contourGaps=0;return;}
    const z=map.getZoom(),size=map.getSize(),origin=map.getPixelOrigin(),paths=[];
    const budget=Math.max(20,Math.min(28,Math.round(C.labels.desktopBudget*size.x*size.y/(960*800))));
    const center=L.point(size.x/2,size.y/2),placed=[],counts={};
    const stations=S.enabled.has('metro')?S.stations.map(s=>map.latLngToContainerPoint([s.lat,s.lng])):[];
    for(const d of S.dests)for(const f of shownFeatures(d)){
      const t=+f.properties.t;
      f.geometry.coordinates.forEach((line,index)=>{
        const p=G.path(line.map(([lng,lat])=>map.layerPointToContainerPoint(map.project([lat,lng],z).subtract(origin))));
        if(p.total<C.labels.minLengthPx)return;
        let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
        for(const q of p.points){x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y);}
        if(x1<0||x0>size.x||y1<0||y0>size.y)return;
        paths.push({d,t,index,path:p,bounds:[x0,y0,x1,y1],key:d.id+':'+t+':'+index,candidates:[],placed:0});
      });
    }
    const priority=e=>e.t===e.d.limit?0:e.t%15===0?1:2;
    for(const entry of paths){
      const p=entry.path,n=Math.min(1600,Math.max(2,Math.ceil(p.total/40)));
      for(let i=0;i<n;i++){
        const s=p.total*(i+.5)/n,q=G.at(p,s),point=L.point(q.x,q.y);
        if(blocked(point,48,20))continue;
        let nearestOther=Infinity,collision=false;
        for(const other of paths){
          if(other===entry)continue;
          const b=other.bounds;if(q.x<b[0]-90||q.x>b[2]+90||q.y<b[1]-90||q.y>b[3]+90)continue;
          const dist=G.distance(other.path,q);
          if(dist<10){collision=true;break;}
          if(other.d!==entry.d)nearestOther=Math.min(nearestOther,dist);
        }
        if(collision)continue;
        const text=(S.heatVisible||nearestOther<85?letter(entry.d)+'·':'')+entry.t+'min';
        const width=Math.ceil(measure.measureText(text).width)+2,place=G.placement(p,s,width,C.labels.gapPadding);
        if(!place)continue;
        const rad=place.angle*Math.PI/180,bw=Math.abs(Math.cos(rad))*width+Math.abs(Math.sin(rad))*14,bh=Math.abs(Math.sin(rad))*width+Math.abs(Math.cos(rad))*14;
        if(blocked(point,bw+10,bh+6)||stations.some(a=>Math.abs(a.x-q.x)<bw/2+C.aux.stationRadius+5&&Math.abs(a.y-q.y)<bh/2+C.aux.stationRadius+5))continue;
        // Check the entire text span against other contour paths, not only its center.
        if(paths.some(other=>other!==entry&&[place.gap[0]+4,place.gap[1]-4].some(a=>{
          const r=G.at(p,a),b=other.bounds;
          return r.x>=b[0]-8&&r.x<=b[2]+8&&r.y>=b[1]-8&&r.y<=b[3]+8&&G.distance(other.path,r)<8;
        })))continue;
        entry.candidates.push({entry,s,place,text,point,bw,bh,score:point.distanceTo(center)+Math.abs(place.angle)*.4});
      }
      entry.candidates.sort((a,b)=>a.score-b.score);
    }
    const queue=paths.sort((a,b)=>priority(a)-priority(b)||b.t-a.t||a.d.slot-b.d.slot);
    const memberCap=Math.ceil(budget/Math.max(1,S.dests.filter(d=>d.res).length))+1;
    function choose(entry){
      if(placed.length>=budget||entry.placed>=C.labels.maxPerPath||(counts[entry.d.id]||0)>=memberCap)return false;
      const candidate=entry.candidates.find(c=>!placed.some(o=>
        o.point.distanceTo(c.point)<C.labels.distance||
        (o.entry.key===entry.key&&Math.abs(o.s-c.s)<C.labels.pathDistance)||
        (Math.abs(o.point.x-c.point.x)<(o.bw+c.bw)/2+8&&Math.abs(o.point.y-c.point.y)<(o.bh+c.bh)/2+8)));
      if(!candidate)return false;
      const {place,text,point}=candidate,{d,t}=entry;
      let plan=gapPlans.get(entry.key);if(!plan){plan={path:entry.path,gaps:[]};gapPlans.set(entry.key,plan);}plan.gaps.push(place.gap);
      const ll=map.containerPointToLatLng(point);
      L.marker(ll,{pane:'labels',interactive:false,keyboard:false,icon:L.divIcon({className:'iso-label',html:`<span class="contour-number" data-member="${letter(d)}" data-minute="${t}" data-path="${entry.index}" data-path-key="${entry.key}" data-arc-px="${candidate.s.toFixed(2)}" data-gap-px="${(place.gap[1]-place.gap[0]).toFixed(2)}" data-text-px="${place.width}" style="--member:${memberColor(d)};color:${contourColor(d)};opacity:1;transform:rotate(${place.angle.toFixed(2)}deg)" aria-label="${letter(d)} ${t} 分钟">${esc(text)}</span>`,iconSize:[place.width,14],iconAnchor:[place.width/2,7]})}).addTo(labels);
      placed.push(candidate);labelPoints.push(point);entry.placed++;counts[d.id]=(counts[d.id]||0)+1;return true;
    }
    // Give every visible time level a first opportunity before repeating long paths.
    const seen=new Set();
    for(const entry of queue){const key=entry.d.id+':'+entry.t;if(!seen.has(key)&&choose(entry))seen.add(key);}
    for(let round=1;round<C.labels.maxPerPath;round++)for(const entry of queue)choose(entry);
    S.dests.forEach(drawMember);refreshMetroBadges();refreshStationLabels();
    $('#map').dataset.zoom=z;$('#map').dataset.contourLabels=labelPoints.length;
    $('#map').dataset.contourGaps=[...gapPlans.values()].reduce((n,p)=>n+p.gaps.length,0);
    $('#map').dataset.contourGapPaths=gapPlans.size;
  }


  function updatePickPrompt(){
    const memberLetter=letter(S.picking);
    $('#pickmsg').textContent='点击地图设置 '+memberLetter+' 的目的地';
    $('#q').placeholder='搜索后选择“设为 '+memberLetter+'”';
  }
  function startPick(d){
    S.picking=d;
    renderMembers();
    updatePickPrompt();
    $('#pickbar').hidden=false;
    $('#map').classList.add('picking');
    if(mobile())collapseSheet();
    drawLabels();
  }
  function endPick(){
    const previous=S.picking;
    S.picking=null;
    if(previous&&previous.lat==null)renderMembers();
    else all('.member-pick').forEach(el=>el.setAttribute('aria-pressed','false'));
    $('#pickbar').hidden=true;
    $('#map').classList.remove('picking');
    $('#q').placeholder='搜索公司、学校、地铁站或小区';
  }
  function setLocation(d,lat,lng,name){
    const follows=S.locked&&S.probe&&Math.abs(S.probe.lat-d.lat)<.000001&&Math.abs(S.probe.lng-d.lng)<.000001;
    if(d.lat==null)d.visible=true;
    d.lat=lat;
    d.lng=lng;
    d.place=name||nearestName(lat,lng);
    endPick();
    persist();
    updatePin(d);
    compute(d);
    if(follows)probeAt(lat,lng,true,d.place);
    else renderProbe();
  }
  $('#pick-cancel').onclick=()=>{endPick();drawLabels();};
  const distance=(a,b,c,d)=>{const p=Math.PI/180,x=Math.sin((c-a)*p/2)**2+Math.cos(a*p)*Math.cos(c*p)*Math.sin((d-b)*p/2)**2;return 12742017.6*Math.asin(Math.sqrt(x));};
  function nearest(list,lat,lng,max){let best;for(const p of list){if(Math.abs(p.lat-lat)>.03||Math.abs(p.lng-lng)>.04)continue;const d=distance(lat,lng,p.lat,p.lng);if(d<max){max=d;best=p;}}return best;}
  function nearestName(lat,lng){const p=nearest(S.stations,lat,lng,500)||nearest(S.coms,lat,lng,300)||nearest(S.places,lat,lng,2500);return p?p.name+'附近':'所选位置';}
  function probeAt(lat,lng,lock=false,name=''){if(lock)hover.cancel();S.probe={lat,lng,name};S.locked=lock;renderProbe();if(lock){if(mobile())expandSheet();drawLabels();}}
  // Keep the live card and unchanged buttons/text nodes stable during hover.
  function syncProbeChildren(current,next){
    const desired=[...next.childNodes];
    desired.forEach((fresh,i)=>{
      const old=current.childNodes[i];
      if(!old){current.appendChild(fresh.cloneNode(true));return;}
      if(old.nodeType!==fresh.nodeType||old.nodeName!==fresh.nodeName){old.replaceWith(fresh.cloneNode(true));return;}
      if(fresh.nodeType===3){if(old.nodeValue!==fresh.nodeValue)old.nodeValue=fresh.nodeValue;return;}
      if(fresh.nodeType!==1)return;
      for(const a of [...old.attributes])if(!fresh.hasAttribute(a.name))old.removeAttribute(a.name);
      for(const a of [...fresh.attributes])if(old.getAttribute(a.name)!==a.value)old.setAttribute(a.name,a.value);
      syncProbeChildren(old,fresh);
    });
    while(current.childNodes.length>desired.length)current.lastChild.remove();
  }
  function renderProbe(){
    let box=$('#probe');if(!S.probe){if(box)box.remove();return;}if(!S.meta)return;
    if(!box){box=document.createElement('article');box.id='probe';box.className='floating';}
    const parent=mobile()?$('#mobile-probe'):$('#desktop-probe');if(box.parentElement!==parent)parent.appendChild(box);
    const {lat,lng,name}=S.probe,k=S.metric,v=heatValue(k,lat,lng);const times=S.dests.map(d=>({d,t:minutes(d,lat,lng)}));
    const timeRows=times.map(({d,t})=>{
      const time=d.busy?'更新中':d.error?'暂无结果':t==null?'不可达或超过 120 分钟':t>=120?'≥120 分钟（截断）':t+' 分钟';
      return `<div class="probe-row">
        <span><span class="member-key" style="--member:${memberColor(d)}">${letter(d)}</span>${esc(d.name)}</span>
        <b>${time}</b>
      </div>`;
    }).join('');
    const markup=`
      <h2>${esc(name||nearestName(lat,lng))}</h2>
      <p class="probe-meta">${lat.toFixed(5)}, ${lng.toFixed(5)} · ${S.locked?'已固定位置':'跟随鼠标'}</p>
      <div class="probe-price"><span>${titles[k]}</span><b>${format(k,v)}</b>${v==null?'':`<small>${S.meta[k].unit}</small>`}</div>
      <div class="probe-times"><p>通勤估算</p>${timeRows||'<p>设置目的地后查看各成员通勤。</p>'}</div>
      ${S.locked?'<button id="probe-follow" class="text small">恢复跟随鼠标</button>':''}`;
    const template=document.createElement('template');template.innerHTML=markup;syncProbeChildren(box,template.content);
    box.dataset.mode=S.locked?'fixed':'follow';box.dataset.lat=lat;box.dataset.lng=lng;
    if(S.locked)$('#probe-follow').onclick=()=>releaseProbe(true);
  }
  map.on('click',e=>{if(Date.now()<ignoreMapClickUntil)return;if(S.picking)setLocation(S.picking,e.latlng.lat,e.latlng.lng);});
  function canFollow(){return !S.locked&&!S.picking&&!mapMoving&&!S.dests.some(d=>d.dragging);}
  const hover=window.TimeRadiationMapReading.follower(point=>{if(canFollow()){const ll=map.containerPointToLatLng(point);probeAt(ll.lat,ll.lng);}},C.reading.updateInterval);
  function releaseProbe(follow){
    hover.cancel();S.probe=null;S.locked=false;$('#probe')?.remove();
    S.selectedAux=null;resetSelectedLine();refreshAuxPoints();drawLabels();
    if(follow&&S.hoverPoint&&canFollow())hover.push(S.hoverPoint);
  }
  // Capture at the map container, including events over non-bubbling station
  // icons. Ignore controls and active selection/dragging; never bind to cards.
  map.getContainer().addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'||e.target.closest('.leaflet-control'))return;
    S.hoverPoint=map.mouseEventToContainerPoint(e);
    if(!e.buttons&&canFollow())hover.push(S.hoverPoint);else hover.cancel();
  },true);
  map.getContainer().addEventListener('pointerleave',()=>{S.hoverPoint=null;hover.cancel();});
  map.on('movestart',()=>{mapMoving=true;hover.cancel();});
  map.on('moveend',()=>{mapMoving=false;if(S.hoverPoint&&canFollow())hover.push(S.hoverPoint);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.locked&&!$('#about').open)releaseProbe(true);});
  function auxLineStyle(f,type,selected=false){
    if(type!=='metro')return {color:C.aux.color,weight:C.aux.weight+(selected?.2:0),opacity:selected?1:C.aux.opacity,fill:false,dashArray:null,lineCap:'round',lineJoin:'round'};
    const color=C.metro.color;
    const tier=C.metro.tiers.find(t=>map.getZoom()<=t.maxZoom)||C.metro.tiers.at(-1);
    return {color,weight:Math.min(3.5,tier.weight+(selected?C.metro.selectedWeightBonus:0)),opacity:selected?C.metro.selectedOpacity:tier.opacity,fill:false,dashArray:null,lineCap:'round',lineJoin:'round'};
  }
  function resetSelectedLine(){if(S.selectedLine){const l=S.selectedLine;l.setStyle(auxLineStyle(l.feature,l.timeRadiationType));S.selectedLine=null;}}
  function refreshLineStyles(){for(const type of ['metro','bus'])S.layers[type]?.eachLayer(l=>l.setStyle(auxLineStyle(l.feature,type,l===S.selectedLine)));}
  function attachLine(f,l,type){
    l.feature=f;l.timeRadiationType=type;l.on('add',()=>{const el=l.getElement();if(el){el.dataset.lineKind=type;el.dataset.lineRef=f.properties.ref||'';el.setAttribute('aria-label',f.properties.name||'线路');if(type==='metro'){el.dataset.subpixel='true';el.style.shapeRendering='geometricPrecision';}}});l.bindTooltip(esc(f.properties.name||'线路'),{sticky:true});
    l.on('click',e=>{L.DomEvent.stopPropagation(e);resetSelectedLine();S.selectedLine=l;l.setStyle(auxLineStyle(f,type,true));probeAt(e.latlng.lat,e.latlng.lng,true,f.properties.name);});
  }
  function buildLines(fc,type){
    if(type==='metro'){
      const group=L.featureGroup();
      for(const f of fc.features.filter(f=>f.properties.kind==='line')){
        const depth=f.geometry.type==='MultiLineString'?1:0;
        const latlngs=L.GeoJSON.coordsToLatLngs(f.geometry.coordinates,depth);
        const l=new Transit.Polyline(latlngs,{renderer:metroRenderer,smoothFactor:0,...auxLineStyle(f,type)});attachLine(f,l,type);group.addLayer(l);
      }
      return group;
    }
    return L.geoJSON(fc,{renderer:lineRenderer,smoothFactor:1,style:f=>auxLineStyle(f,type),onEachFeature:(f,l)=>attachLine(f,l,type)});
  }

  function metroColor(ref){return C.metro.color;}
  function refreshMetroBadges(){
    metroBadges.clearLayers();badgePoints=[];if(!S.enabled.has('metro'))return;
    const size=map.getSize(),occupied=labelPoints.slice();
    const stationPoints=S.stations.map(s=>map.latLngToContainerPoint([s.lat,s.lng]));
    const candidates=[];
    for(const f of S.metroFeatures){
      const ref=String(f.properties.ref),width=M.badgeWidth(ref);
      for(const [part,line] of f.geometry.coordinates.entries()){
        const p=G.path(line.map(c=>{const q=map.latLngToContainerPoint([c[1],c[0]]);return {x:q.x,y:q.y};}));
        if(p.total<60)continue;
        const n=Math.min(1600,Math.max(2,Math.ceil(p.total/70)));
        for(let i=0;i<n;i++){
          const arc=p.total*(i+.5)/n,q=G.at(p,arc),point=L.point(q.x,q.y);
          if(blocked(point,width+8,22)||stationPoints.some(s=>s.distanceTo(point)<width/2+12))continue;
          if(!G.placement(p,arc,width,2))continue;
          candidates.push({f,ref,part,arc,point,width,score:point.distanceTo(L.point(size.x/2,size.y/2))});
        }
      }
    }
    candidates.sort((a,b)=>a.score-b.score);
    const added=[];const budget=Math.max(8,Math.min(26,Math.round(size.x*size.y/35000)));
    function put(c){
      if(added.length>=budget||occupied.some(q=>q.distanceTo(c.point)<Math.max(72,c.width+20))||added.some(a=>a.ref===c.ref&&a.part===c.part&&Math.abs(a.arc-c.arc)<C.metro.badgePathDistance))return false;
      const color=metroColor(c.ref),ll=map.containerPointToLatLng(c.point);
      L.marker(ll,{pane:'metroBadges',interactive:true,bubblingMouseEvents:false,keyboard:true,title:c.f.properties.name,icon:L.divIcon({className:'metro-badge-icon',html:`<span class="metro-badge" data-metro-ref="${esc(c.ref)}" style="width:${c.width}px;background:${color};color:${M.textColor(color)}">${esc(c.ref)}</span>`,iconSize:[Math.max(20,c.width+6),20],iconAnchor:[Math.max(20,c.width+6)/2,10]})}).bindTooltip(esc(c.f.properties.name)).on('click',()=>probeAt(ll.lat,ll.lng,true,c.f.properties.name)).addTo(metroBadges);
      added.push(c);occupied.push(c.point);badgePoints.push(c.point);return true;
    }
    const refs=new Set();for(const c of candidates)if(!refs.has(c.ref)&&put(c))refs.add(c.ref);
    for(const c of candidates)put(c);
    $('#map').dataset.metroBadges=added.length;
  }
  function stationTooltip(s){return s.displayName+' · '+s.refs.map(r=>/^\d+$/.test(r)?r+'号线':r).join('/')+(s.transfer?' · 换乘站':'');}
  function addMetroStation(s){
    const kind=M.stationKind(s.refs),transfer=kind==='transfer',color=metroColor(s.refs[0]);
    const radius=transfer?C.metro.transferRadius:C.metro.ordinaryRadius,weight=transfer?C.metro.transferWeight:C.metro.ordinaryWeight;
    L.marker([s.lat,s.lng],{pane:'metroStations',bubblingMouseEvents:false,title:stationTooltip(s),icon:L.divIcon({className:'metro-station-icon',html:`<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle data-station="${esc(s.name)}" data-station-id="${s.id}" data-station-kind="${kind}" data-refs="${esc(s.refs.join(','))}" cx="8" cy="8" r="${radius}" fill="${transfer?'#FFFFFF':color}" stroke="${color}" stroke-width="${weight}"/></svg>`,iconSize:[16,16],iconAnchor:[8,8]})}).bindTooltip(esc(stationTooltip(s))).on('click',()=>{S.selectedAux=s;probeAt(s.lat,s.lng,true,s.displayName);refreshAuxPoints();}).addTo(auxPoints);
  }

  const poiShapes={'公服':'<path d="M3 14V4h10v10M1 14h14M6 4V1h4v3M6 8h4M8 6v4"/>','商业':'<path d="M2 6h12l-1-4H3L2 6Zm1 0v8h10V6M6 14V9h4v5"/>','教育':'<path d="m1 5 7-3 7 3-7 3-7-3Zm3 2v5l4 2 4-2V7M15 5v7"/>','公园':'<path d="m8 1 5 7h-3l4 4H2l4-4H3l5-7Zm0 11v3"/>'};
  function syncFacilityControls(){
    $('#facilities-visible').checked=S.facilitiesVisible;
    for(const el of all('[data-layer]'))if(facilityKeys.includes(el.dataset.layer)){el.checked=S.facilityChoices.has(el.dataset.layer);el.disabled=!S.facilitiesVisible;}
    $('#map').dataset.facilitiesVisible=S.facilitiesVisible;
  }
  function auxiliarySelected(){return S.selectedLine&&facilityKeys.includes(S.selectedLine.timeRadiationType)||S.selectedAux&&(S.selectedAux.refs||S.selectedAux.group||S.coms.includes(S.selectedAux));}
  async function toggleAux(key,on,remember=true,render=true){
    const facility=facilityKeys.includes(key);
    if(facility&&remember){if(on)S.facilityChoices.add(key);else S.facilityChoices.delete(key);persistPrefs();}
    const effective=on&&(!facility||S.facilitiesVisible);
    if(effective)S.enabled.add(key);else S.enabled.delete(key);
    if(!effective&&key==='metro'&&(S.selectedAux?.refs||S.selectedLine?.timeRadiationType==='metro'))releaseProbe(false);
    try{
      if(key==='bus'&&effective&&!S.layers.bus){S.loadingLayers.bus ||= json('data/bus.geojson').then(fc=>S.layers.bus=buildLines(fc,'bus')).finally(()=>{delete S.loadingLayers.bus;});await S.loadingLayers.bus;}
      if(key==='districts'&&!S.layers.districts)S.layers.districts=L.geoJSON(S.districts,{renderer:renderers.aux,interactive:false,style:{color:C.aux.color,weight:.8,opacity:.5,fill:false,dashArray:null}});
      const layer=S.layers[key];if(layer){if(S.enabled.has(key))layer.addTo(map);else map.removeLayer(layer);}
      $('#layer-error').textContent='';if(render){refreshAuxPoints();drawLabels();}
    }catch{if(S.enabled.has(key))$('#layer-error').textContent='图层加载失败，请关闭后重试。';}
  }
  async function toggleFacilities(visible){
    S.facilitiesVisible=visible;persistPrefs();syncFacilityControls();
    for(const key of facilityKeys){if(visible&&S.facilityChoices.has(key))S.enabled.add(key);else{S.enabled.delete(key);if(S.layers[key])map.removeLayer(S.layers[key]);}}
    if(!visible&&auxiliarySelected())releaseProbe(false);
    refreshAuxPoints();drawLabels();
    await Promise.all(facilityKeys.map(key=>toggleAux(key,S.facilityChoices.has(key),false,false)));
    refreshAuxPoints();drawLabels();
  }
  function refreshAuxPoints(){
    auxPoints.clearLayers();const z=map.getZoom(),bounds=map.getBounds().pad(.05);
    if(S.enabled.has('metro'))S.stations.filter(s=>bounds.contains([s.lat,s.lng])).forEach(addMetroStation);
    if(S.enabled.has('communities')&&z>=C.aux.communityZoom)S.coms.filter(c=>bounds.contains([c.lat,c.lng])).forEach(c=>L.circleMarker([c.lat,c.lng],{renderer:renderers.aux,radius:2,color:C.aux.color,weight:.5,fillColor:C.aux.color,fillOpacity:.55,bubblingMouseEvents:false}).bindTooltip(esc(c.name)).on('click',()=>{S.selectedAux=c;probeAt(c.lat,c.lng,true,c.name);refreshAuxPoints();}).addTo(auxPoints));
    const occupied=[];
    S.pois.filter(p=>S.enabled.has(p.group)&&bounds.contains([p.lat,p.lng])).forEach(p=>{const pt=map.latLngToContainerPoint([p.lat,p.lng]);if(occupied.some(q=>q.distanceTo(pt)<20))return;occupied.push(pt);L.marker([p.lat,p.lng],{pane:'aux',bubblingMouseEvents:false,title:p.name||p.cat,icon:L.divIcon({className:'poi-icon',html:'<svg viewBox="0 0 16 16" aria-hidden="true">'+poiShapes[p.group]+'</svg>',iconSize:[20,20],iconAnchor:[10,10]})}).bindTooltip(esc(p.cat)+' · '+esc(p.name)).on('click',()=>{S.selectedAux=p;probeAt(p.lat,p.lng,true,p.name||p.cat);refreshAuxPoints();}).addTo(auxPoints);});
    if(S.selectedAux){const p=S.selectedAux;L.circleMarker([p.lat,p.lng],{renderer:renderers.aux,radius:5,color:C.tokens.accent,weight:1.5,fill:false,interactive:false}).addTo(auxPoints);}
    if(S.enabled.has('districts'))(S.districtLabels||[]).forEach(p=>{const lat=p.lat,lng=p.lng??p.lon;if(!lat||!lng)return;L.marker([lat,lng],{pane:'aux',interactive:false,keyboard:false,icon:L.divIcon({className:'district-label',html:esc(p.name),iconSize:[72,20],iconAnchor:[36,10]})}).addTo(auxPoints);});
    refreshStationLabels();
  }
  function refreshStationLabels(){
    stationLabels.clearLayers();const z=map.getZoom(),size=map.getSize(),tier=M.labelTier(z);
    if(!S.enabled.has('metro')){$('#map').dataset.stationNames='0';$('#map').dataset.stationNameCandidates='0';return;}
    const rect=$('#map').getBoundingClientRect(),occupied=[],obstacles=[];
    for(const el of all('.iso-label,.metro-badge,.destination-icon,#legend,#probe,#pickbar,.leaflet-control')){
      if(el.hidden||getComputedStyle(el).display==='none')continue;const r=el.getBoundingClientRect();
      obstacles.push({x:r.left-rect.left,y:r.top-rect.top,w:r.width,h:r.height});
    }
    const important=C.metro.importantStations;
    const visible=S.stations.map(s=>({s,p:map.latLngToContainerPoint([s.lat,s.lng])})).filter(({p})=>p.x>=0&&p.y>=0&&p.x<=size.x&&p.y<=size.y);
    for(const {p} of visible)obstacles.push({x:p.x-5,y:p.y-5,w:10,h:10});
    const candidates=visible.filter(({s})=>M.nameEligible(s,z,important)).sort((a,b)=>Number(b.s.transfer)-Number(a.s.transfer)||Number(important.includes(b.s.name))-Number(important.includes(a.s.name))||a.p.distanceTo(L.point(size.x/2,size.y/2))-b.p.distanceTo(L.point(size.x/2,size.y/2)));
    const textMeasure=document.createElement('canvas').getContext('2d');textMeasure.font='500 '+tier.font+'px '+getComputedStyle(document.body).fontFamily;
    let placed=0;
    for(const {s,p} of candidates){
      const name=s.displayName||s.name,w=Math.ceil(textMeasure.measureText(name).width)+4,h=Math.ceil(tier.font+5);
      const box=M.placeName(p,w,h,size,occupied,obstacles,tier.level==='all');if(!box)continue;occupied.push(box);
      const end=L.point(Math.max(box.x,Math.min(box.x+w,p.x)),Math.max(box.y,Math.min(box.y+h,p.y)));
      const leader=p.distanceTo(end)>15;
      if(leader)L.polyline([map.containerPointToLatLng(p),map.containerPointToLatLng(end)],{pane:'stationNames',color:C.metro.color,weight:.6,opacity:.65,interactive:false}).addTo(stationLabels);
      L.marker([s.lat,s.lng],{pane:'stationNames',interactive:false,keyboard:false,icon:L.divIcon({className:'station-label metro-name',html:`<span data-station-name="${esc(s.name)}" data-station-label-zoom="${z}" data-station-leader="${leader}" style="font-size:${tier.font}px;line-height:${h}px">${esc(name)}</span>`,iconSize:[w,h],iconAnchor:[p.x-box.x,p.y-box.y]})}).addTo(stationLabels);placed++;
    }
    $('#map').dataset.stationNames=placed;$('#map').dataset.stationNameCandidates=candidates.length;$('#map').dataset.stationNameFont=tier.font;
  }
  function renderDistricts(){if(!S.stats)return;const k=S.metric==='rent'?'rent_psqm':S.metric;$('#district-metric').textContent=titles[S.metric];$('#district-unit').textContent=S.meta[S.metric].unit;$('#district-rows').innerHTML=[{...S.stats.city,name:'全市'},...S.stats.districts].map(d=>`<tr><td><button class="text" data-district="${esc(d.name)}">${esc(d.name)}</button></td><td>${format(S.metric,d[k])}</td></tr>`).join('');all('[data-district]').forEach(b=>b.onclick=()=>{if(b.dataset.district==='全市')map.fitBounds([[38.62,116.78],[40.18,118.0]]);else{const f=S.districts.features.find(f=>f.properties.name===b.dataset.district);if(f)map.fitBounds(L.geoJSON(f).getBounds(),{padding:[24,24]});}collapseSheet();});}
  let searchIndex=[];
  function search(){const q=$('#q').value.trim(),box=$('#search-results');if(!q){box.hidden=true;return;}const hits=searchIndex.filter(p=>p.name.includes(q)).sort((a,b)=>a.name.indexOf(q)-b.name.indexOf(q)||a.pr-b.pr||a.name.length-b.name.length).slice(0,10);box.innerHTML=hits.length?hits.map((p,i)=>`<div class="search-result"><strong>${esc(p.name)}</strong><small>${esc(p.type)}</small><div class="result-actions"><button data-locate="${i}">定位</button><button data-dest="${i}" ${!S.picking&&!S.dests.some(x=>x.lat==null)&&S.dests.length>=3?'disabled title="先点击成员卡片的地点文字"':''}>${S.picking?'设为 '+letter(S.picking):'设为目的地'}</button></div></div>`).join(''):'<p class="muted" style="padding:12px">没有找到此地点，可直接在地图选点。</p>';box.hidden=false;box.querySelectorAll('[data-locate]').forEach(b=>b.onclick=()=>{const p=hits[+b.dataset.locate];box.hidden=true;map.setView([p.lat,p.lng],15);probeAt(p.lat,p.lng,true,p.name);});box.querySelectorAll('[data-dest]').forEach(b=>b.onclick=()=>{const p=hits[+b.dataset.dest],d=S.picking||S.dests.find(x=>x.lat==null)||newMember();if(!d)return;setLocation(d,p.lat,p.lng,p.name);box.hidden=true;$('#q').value='';map.setView([p.lat,p.lng],13);collapseSheet();});}
  $('#q').oninput=debounce(search,100);$('#q').onkeydown=e=>{if(e.key==='Escape')$('#search-results').hidden=true;if(e.key==='ArrowDown'){$('#search-results button')?.focus();e.preventDefault();}};
  document.addEventListener('click',e=>{if(!e.target.closest('.search'))$('#search-results').hidden=true;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.picking)$('#pick-cancel').click();});
  function updateSummary(){}
  function collapseSheet(){}
  function expandSheet(){}
  window.addEventListener('resize',debounce(()=>{map.invalidateSize({pan:false});renderProbe();redraw();},100));
  $('#add-member').onclick=()=>{const d=newMember();if(d)startPick(d);};$('#common').onchange=()=>{S.common=$('#common').checked;renderMembers();redraw();updateCommon();};
  all('[data-metric]').forEach(b=>b.onclick=()=>{S.metric=b.dataset.metric;updateHeat();});$('#heat-visible').onchange=e=>{S.heatVisible=e.target.checked;updateHeat();};$('#opacity').oninput=e=>{S.opacity=+e.target.value/100;heat?.setOpacity(S.opacity);$('#opacity-value').textContent=e.target.value+'%';$('#legend-ramp').style.opacity=S.opacity;persistPrefs();};
  $('#dest-visible').onchange=e=>{S.showDests=e.target.checked;if(!S.showDests){S.common=false;$('#common').checked=false;clearCommon();}updateCommonControl();redraw();};all('[data-layer]').forEach(el=>el.onchange=()=>toggleAux(el.dataset.layer,el.checked));$('#facilities-visible').onchange=e=>toggleFacilities(e.target.checked);
  $('#about-open').onclick=()=>$('#about').showModal();$('#about-close').onclick=()=>$('#about').close();
  map.on('zoomend',()=>{refreshLineStyles();redraw();});map.on('moveend',()=>{drawLabels();refreshAuxPoints();});
  try{
    const r=await Promise.all([json('data/heat_meta.json'),json('engine/modes.json'),json('data/communities.json'),json('data/metro.geojson'),json('data/pois.json'),json('data/districts.geojson'),json('data/districts_stats.json'),json('data/places.json'),json('earth/district_labels.json'),json('earth/metro-display-v4.geojson?v='+C.version),json('earth/metro-stations-display.json?v='+C.version)]);
    [S.meta,S.modes]=r;S.coms=r[2].rows.map(row=>{const o={};r[2].cols.forEach((k,i)=>o[k]=row[i]);o.lng=o.lon;return o;});const stationMeta=new Map(r[10].stations.map(s=>[s.name,s]));S.stations=r[3].features.filter(f=>f.properties.kind==='station').map(f=>({...stationMeta.get(f.properties.name),name:f.properties.name,lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0],lines:f.properties.lines}));S.metroFeatures=r[9].features;S.layers.metro=buildLines(r[9],'metro');S.pois=r[4].rows.map(x=>({group:x[0],cat:x[1],name:x[2],lng:x[3],lat:x[4]}));S.districts=r[5];S.stats=r[6];S.places=r[7].map(x=>({type:x[0],name:x[1],lng:x[2],lat:x[3]}));S.districtLabels=r[8];
    await Promise.all(['rent','price','yield'].map(async k=>{const res=await fetch('data/heat_'+k+'.bin');if(!res.ok)throw Error('数值数据加载失败');S.bins[k]=new Uint16Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());}));
    searchIndex=[...S.stations.map(p=>({...p,name:/站$/.test(p.name)?p.name:p.name+'站',type:'地铁站',pr:0})),...S.places.map(p=>({...p,type:'地名',pr:1})),...S.pois.filter(p=>p.name).map(p=>({...p,type:p.cat,pr:2})),...S.coms.map(p=>({...p,type:'小区 · '+p.district,pr:3}))];
    $('#about-body').innerHTML='<h3>数据范围</h3><p>'+esc(S.meta.sources)+'</p><p>底图、路网、公交、地铁与设施来自项目现有 OpenStreetMap 天津数据包。保留原始底图及离线瓦片，不加载外部地图服务。</p><h3>通勤估算</h3><p>通勤计算在浏览器内完成。首次选择出行方式时会下载相应路网，目的地保存在当前浏览器。按 250 米墨卡托网格计算，平滑后每 5 分钟生成一条等时线。目的地附近允许短距离直接步行接驳，围墙和河流可能导致实际绕行。点查读取分钟网格，线附近可能与平滑轮廓有少量差异。没有实时路况与真实时刻表，公交完整性取决于 OSM 记录。</p><ul>'+S.modes.map(m=>'<li><b>'+esc(m.name)+'</b>：'+esc(m.desc)+'</li>').join('')+'</ul><h3>区域价格</h3><p>整租月租按面积折算，单位为元/㎡·月。每个小区挂牌中位数经原有自适应核插值，150 米墨卡托网格（天津实地约 116 米）；离现有小区样本超过 1.5 公里留空。租金回报率 = 单位月租 × 12 ÷ 单价 × 100%。目前只有一期价格数据。</p><p>房价和租金采用固定的全市与中心城区平衡分位映射，将集中区间拉开色差：全市有效栅格与中心城区有效栅格各占 50% 权重。中心城区显示参考框为北纬 39.02–39.23、东经 117.08–117.34，不代表行政边界。按有效栅格面积统计，不是房源数量分位；缩放和平移不会改变同一价格的颜色。色距不代表等额价差，图例与地图使用同一映射；租金回报率沿用原固定映射。米白至橙棕色只表示数值大小，不表示推荐程度。热力有效像素原有遮罩保持不变，整体可见程度只由图层 opacity 控制。</p><h3>使用说明</h3><p>点击 A/B/C 显示或隐藏通勤范围。成员尚未设置位置时，点击字母即可在地图选点。点击地点文字可重新选点。</p><p>共同可达按已设置目的地的成员计算，空白成员卡片不参与；已设置目的地的成员即使隐藏图层仍参与。各成员均须在各自上限内；两人时间差为绝对差值，三人为最大值减最小值。缺失、不可达或 120 分钟截断结果不比较。价格为挂牌口径，不是成交价。</p><h3>等时线颜色</h3><p>开启热力时，A / B / C 分别为白色 #FFFFFF、浅灰 #D1D1D1、浅灰 #AAAAAA；按 CIELAB 感知明度约 100 / 83.8 / 69.6 排列。约 14–16 个明度单位是本图的设计间隔，不是对所有屏幕和观察者都有效的辨色阈值。保留线上 A/B/C 标注辅助识别。关闭热力后恢复原成员色。</p><h3>显示与数据限制</h3><p>标签只避让可控制的叠加文字，无法读取底图瓦片中的全部地名。地图有 9 种出行模式；公服类别不推断“大型”或“三甲”等等级。</p><details><summary>调试信息</summary><p>Leaflet '+esc(L.version)+'；热力 '+S.meta.nx+' × '+S.meta.ny+'；小区 '+S.coms.length+' 个。热力版本 '+C.version+'。</p></details>';
    const saved=load('time_radiation_tianjin_v27_destinations');const valid=Array.isArray(saved)?saved.filter(o=>o&&typeof o==='object'&&!Array.isArray(o)&&((o.lat==null&&o.lng==null)||(Number.isFinite(o.lat)&&Number.isFinite(o.lng)&&o.lat>=38.1&&o.lat<=40.7&&o.lng>=116.1&&o.lng<=118.7))).slice(0,3):[];
    if(valid.length){
      // Older saved lists may have gaps or predate the slot field.
      const savedSlot=(member,index)=>Number.isInteger(member.slot)&&member.slot>=0&&member.slot<3?member.slot:index;
      valid.map((member,index)=>({member,slot:savedSlot(member,index)}))
        .sort((a,b)=>a.slot-b.slot)
        .forEach(({member,slot})=>newMember({...member,name:member.name||['我','伴侣','家人'][slot]}));
    }else if(!Array.isArray(saved)||saved.length)newMember({name:'我',mode:'metro',limit:45});renderMembers();updateHeat();syncFacilityControls();await Promise.all(facilityKeys.map(key=>toggleAux(key,S.facilityChoices.has(key),false,false)));refreshAuxPoints();drawLabels();
    // Review URLs may adjust the viewport, but never replace saved destinations.
    const review=new URLSearchParams(location.search).get('review');
    if(['city','local','metro'].includes(review))map.setView(review==='city'?[39.4,117.35]:[39.11,117.2],review==='city'?9:13,{animate:false});
    const reviewZoom=Number(new URLSearchParams(location.search).get('z'));if(review&&Number.isInteger(reviewZoom)&&reviewZoom>=8&&reviewZoom<=18)map.setView(review==='city'?[39.4,117.35]:[39.11,117.2],reviewZoom,{animate:false});
    document.body.dataset.ready='true';
  }catch(e){$('#members').innerHTML='<p class="error">数据加载失败：'+esc(e.message)+'。请使用新版 Chrome 或 Edge，检查网络后刷新。</p>';}
})();
