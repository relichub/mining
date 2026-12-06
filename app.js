import {STORAGE_KEY,ORES,ORE_MAP,createState,summary,resetProgress,parseQuantity,validateState,serializeBackup,uid,clone,collectionSummary,adjustCollection,saveSession,serializeHistory,parseImport,mergeHistory,activeRotation,scopeRows,scopeLocations,catalogRows,getSpot,addGeneralSpot,moveGeneralSpot,setGeneralOres,spotUsage,deleteGeneralSpot,deleteGeneralCity,setEntryQuantity,createRotation,duplicateRotation,addRotationSpot,removeRotationSpot,moveRotationSpot,addRotationCity,removeRotationCity,visibleCities,orderedCities,moveCity,isFixedCity,cityCategoryLabel} from './model.js';
const $=selector=>document.querySelector(selector);
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=value=>value.toLocaleString('en-GB');
const icons={
  plus:'<path d="M12 5v14M5 12h14"/>',
  edit:'<path d="m15 4 5 5M4 20l5-1L20 8a2 2 0 0 0-5-5L4 14v6Z"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  up:'<path d="m6 15 6-6 6 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  drag:'<path d="M8 5h1m6 0h1M8 12h1m6 0h1M8 19h1m6 0h1"/>'
};
const icon=key=>'<svg viewBox="0 0 24 24" aria-hidden="true"'+(key==='chevron'?' class="chevron"':'')+'>'+icons[key]+'</svg>';
const sprite=ore=>ore.sprite?`<img class="ore-sprite" src="assets/ores/${ore.sprite}" alt="" width="28" height="28">`:'<span class="sprite-space" title="Sprite unavailable on the Mining Wiki" aria-hidden="true"></span>';
let state=createState(),query='',undoState=null,oreTarget=null,selectTarget=null,timer,storageBlocked=false,historyVisible=false,dragged=null,draggedCity=null,touchCity=null,migrated=false,cityClickBlockedUntil=0;
try{
  const saved=localStorage.getItem(STORAGE_KEY);
  if(saved){const input=JSON.parse(saved);state=validateState(input);migrated=input.schemaVersion!==5||input.locations.some(city=>city.name.toLowerCase()==='eleonore'||((city.id==='location-7'||city.systemKey==='falcon')&&city.category!=='special'));}
}catch{
  storageBlocked=true;$('#storage-warning').hidden=false;
  $('#storage-warning').textContent='Saved data could not be read. Your existing data has been preserved. Import a full backup to recover it.';
  $('#save-status').textContent='Saving unavailable';
}
function persist(invalidateUndo=true){
  if(invalidateUndo){undoState=null;$('#undo').hidden=true;}
  if(storageBlocked)return;
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));$('#save-status').textContent='Saved';$('#storage-warning').hidden=true;}
  catch{$('#save-status').textContent='Not saved';$('#storage-warning').hidden=false;$('#storage-warning').textContent='Browser storage is unavailable or full. Export a backup to keep your changes.';}
}
function notify(message,before=null){
  clearTimeout(timer);undoState=before;$('#toast-message').textContent=message;$('#undo').hidden=!before;$('#toast').hidden=false;
  if(!before)timer=setTimeout(()=>$('#toast').hidden=true,5000);
}
function commit(message,operation){
  const before=clone(state);operation();persist();render();if(message)notify(message,before);
}
function confirmAction(title,copy,label){
  const dialog=$('#confirm-dialog');
  $('#confirm-title').textContent=title;$('#confirm-copy').textContent=copy;$('#confirm-action').textContent=label;
  dialog.returnValue='cancel';dialog.showModal();
  return new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true}));
}
const selectedCity=()=>state.locations.find(l=>l.id===state.settings.selectedLocationId)||null;
const generalView=()=>state.settings.view==='general';
const currentRotation=()=>generalView()?null:activeRotation(state);
const canTrack=()=>!generalView()&&Boolean(activeRotation(state));
const currentRows=()=>generalView()?catalogRows(state):scopeRows(state);
const findRecord=element=>currentRows().find(item=>item.spot.id===element.closest('[data-record]')?.dataset.record)?.spot;
function matchesSpot(spot,cityName=''){
  const q=query.trim().toLowerCase();
  return !q||cityName.toLowerCase().includes(q)||spot.name.toLowerCase().includes(q)||spot.ores.some(item=>ORE_MAP.get(item.ore).name.toLowerCase().includes(q));
}
function matchesStatus(spot){return generalView()||state.settings.filter==='all'||(state.settings.filter==='completed'?spot.completed:!spot.completed);}
function renderCollection(){
 const collected=collectionSummary(state),focused=document.activeElement?.closest('[data-adjust]');
 const focusKey=focused?[focused.dataset.adjust,focused.dataset.collectionOre]:null,disabled=canTrack()?'':' disabled';
 $('#ores').textContent=number(collected.total);$('#collection-total').textContent=number(collected.total);
 $('#collected-ores').innerHTML=ORES.filter(ore=>collected.byOre[ore.id]>0).map(ore=>'<div class="collected-item">'+sprite(ore)+'<span class="collected-name">'+ore.name.replace(' Ore','')+'</span><button data-adjust="-1" data-collection-ore="'+ore.id+'" aria-label="Remove one '+ore.name+'" class="step-button"'+disabled+'>&#8722;</button><strong aria-label="'+ore.name+' quantity">'+number(collected.byOre[ore.id])+'</strong><button data-adjust="1" data-collection-ore="'+ore.id+'" aria-label="Add one '+ore.name+'" class="step-button"'+disabled+'>+</button></div>').join('');
 if(focusKey)$('[data-adjust="'+focusKey[0]+'"][data-collection-ore="'+focusKey[1]+'"]')?.focus({preventScroll:true});
 $('#save-session').disabled=!canTrack()||collected.total===0;
 document.querySelectorAll('[data-collect]').forEach(button=>button.setAttribute('aria-disabled',!canTrack()));
}
function updateSummary(){
 const stats=summary(scopeLocations(state));
 for(const key of ['total','completed','remaining'])$('#'+key).textContent=number(stats[key]);
 $('#percent').textContent=stats.percent+'%';$('#overall-progress').value=stats.percent;
 $('#progress-label').textContent=activeRotation(state)?.name||'No rotation selected';
 renderCollection();$('#reset').disabled=!canTrack()||(stats.completed===0&&collectionSummary(state).total===0);
 $('#list-caption').textContent=number(generalView()?state.spots.length:stats.total)+(generalView()?' General spots':' rotation spots');
 document.querySelectorAll('[data-city-group]').forEach(group=>{
  const records=[...group.querySelectorAll('[data-entry]')].map(row=>activeRotation(state)?.entries.find(entry=>entry.id===row.dataset.entry)).filter(Boolean);
  const label=group.querySelector('.group-count');if(label)label.textContent=records.filter(entry=>entry.completed).length+'/'+records.length;
 });
 document.querySelectorAll('[data-select-city]').forEach(button=>{
  const id=button.dataset.selectCity,rows=generalView()?state.spots.filter(s=>s.locationId===id):scopeRows(state).filter(row=>row.location.id===id).map(row=>row.spot);
  const label=button.querySelector('.city-count');if(label)label.textContent=generalView()?rows.length+' spots':rows.filter(s=>s.completed).length+'/'+rows.length;
 });
}
function renderCities(){
 const q=query.trim().toLowerCase(),catalog=catalogRows(state),matchesCity=city=>{
  const spots=catalog.filter(row=>row.location.id===city.id).map(row=>row.spot);
  return (!state.settings.withSpots||spots.length)&&(!q||city.name.toLowerCase().includes(q)||spots.some(spot=>matchesSpot(spot)));
 };
 const cities=orderedCities(state).filter(matchesCity);
 const current=selectedCity(),savedSelection=generalView()&&current?.archived&&matchesCity(current);
 if(!cities.some(city=>city.id===state.settings.selectedLocationId)&&!savedSelection){
  const savedMatch=generalView()&&q?state.locations.find(city=>city.archived&&matchesCity(city)):null;
  const next=savedMatch?.id||cities[0]?.id||null;if(state.settings.selectedLocationId!==next){state.settings.selectedLocationId=next;persist(false);}
 }
 $('#location-count').textContent=visibleCities(state).length;
 const scroll=$('#city-grid').scrollTop;
 $('#city-grid').innerHTML=cities.map(city=>'<div class="city-tile" data-city-category="'+(city.category||'custom')+'" data-city-tile="'+city.id+'"><button class="city-drag-handle" data-drag-city="'+city.id+'" draggable="false" aria-label="Reorder '+esc(city.name)+'" title="Drag to reorder">'+icon('drag')+'</button><button class="city-choice" data-select-city="'+city.id+'" aria-pressed="'+(city.id===state.settings.selectedLocationId)+'" title="'+esc(city.name+' / '+cityCategoryLabel(city))+'"><span>'+esc(city.name)+'</span><span class="city-count"></span></button><button class="city-toggle" data-toggle-city="'+city.id+'" aria-expanded="'+city.open+'" aria-label="'+(city.open?'Minimize ':'Expand ')+esc(city.name)+'">'+icon('chevron')+'</button></div>').join('');
 $('#city-grid').scrollTop=scroll;
}
function applyCityMenu(){
 const collapsed=state.settings.cityMenuCollapsed,nav=$('#city-navigation');
 $('.mining-workspace').classList.toggle('city-menu-collapsed',collapsed);
 nav.setAttribute('aria-hidden',collapsed);if(collapsed)nav.setAttribute('inert','');else nav.removeAttribute('inert');
 $('#toggle-city-menu').setAttribute('aria-expanded',!collapsed);
 $('#toggle-city-menu').setAttribute('aria-label',collapsed?'Expand city menu':'Collapse city menu');
 $('#toggle-city-menu').title=collapsed?'Expand city menu':'Collapse city menu';
}
function updateCityExpansion(){
 document.querySelectorAll('[data-toggle-city]').forEach(button=>{
  const city=state.locations.find(c=>c.id===button.dataset.toggleCity);if(!city)return;
  button.setAttribute('aria-expanded',city.open);button.setAttribute('aria-label',(city.open?'Minimize ':'Expand ')+city.name);
 });
 document.querySelectorAll('[data-city-tile]').forEach(tile=>tile.classList.toggle('is-collapsed',!state.locations.find(c=>c.id===tile.dataset.cityTile)?.open));
 const expand=(element,open)=>{element.classList.toggle('is-collapsed',!open);element.setAttribute('aria-hidden',!open);if(open)element.removeAttribute('inert');else element.setAttribute('inert','');};
 document.querySelectorAll('[data-city-content]').forEach(body=>expand(body,Boolean(state.locations.find(c=>c.id===body.dataset.cityContent)?.open)));
 const city=selectedCity(),open=!generalView()||!city||city.open;
 expand($('#catalog-body'),open);
 $('.spot-workspace').classList.toggle('catalog-collapsed',generalView()&&!open);
 const tools=$('.scope-tools');if(open)tools.removeAttribute('inert');else tools.setAttribute('inert','');
 expand($('#picker-spots-body'),Boolean(city?.open));
 document.querySelectorAll('[data-city-group]').forEach(group=>{
  const open=state.locations.find(c=>c.id===group.dataset.cityGroup)?.open;group.classList.toggle('is-collapsed',!open);
  const tools=group.querySelector('.city-route-tools');if(tools){if(open)tools.removeAttribute('inert');else tools.setAttribute('inert','');}
 });
}
function toggleCity(id){
 const city=state.locations.find(c=>c.id===id);if(!city)return;city.open=!city.open;persist();updateCityExpansion();
}
function oreItem(item,spot){
 const ore=ORE_MAP.get(item.ore),quantity=generalView()?'':'<input class="qty" data-field="quantity" data-ore="'+ore.id+'" type="number" min="0" step="1" inputmode="numeric" value="'+item.quantity+'" aria-label="'+ore.name+' quantity for '+esc(spot.name)+'">';
 const remove=generalView()?'<button class="remove-ore" data-action="remove-ore" data-ore="'+ore.id+'" aria-label="Remove '+ore.name+' from '+esc(spot.name)+'" title="Remove '+ore.name+'">'+icon('close')+'</button>':'';
 return '<div class="spot-ore" title="'+ore.name+'">'+sprite(ore)+quantity+remove+'</div>';
}
function dropdown(markup,label,category='custom'){
 const name=markup.match(/aria-label="([^"]*)"/)?.[1]||'';
 return '<div class="select-control" data-city-category="'+category+'">'+markup.replace('<select','<select hidden tabindex="-1" aria-hidden="true"')+'<button type="button" class="select-trigger" data-select-trigger aria-haspopup="listbox" aria-expanded="false" aria-controls="select-menu" aria-label="'+name+'"><span>'+esc(label)+'</span>'+icon('chevron')+'</button></div>';
}
function row(spot,index){
 const rotation=currentRotation();let identity='';
 if(generalView()){
  const choices=visibleCities(state),current=state.locations.find(city=>city.id===spot.locationId);if(current?.archived)choices.push(current);
  const select='<select class="entry-city" data-field="city" aria-label="City for '+esc(spot.name)+'">'+choices.sort((a,b)=>a.name.localeCompare(b.name,'en')).map(city=>'<option data-city-category="'+(city.category||'custom')+'" value="'+city.id+'"'+(city.id===spot.locationId?' selected':'')+'>'+esc(city.name)+'</option>').join('')+'</select>';
  identity='<input class="spot-name" data-field="name" value="'+esc(spot.name)+'" aria-label="Spot name" maxlength="160" autocomplete="off" spellcheck="false">'+dropdown(select,current?.name||'',current?.category);
 }else identity='<span class="spot-name-label">'+esc(spot.name)+'</span>';
 const order=rotation?'<button class="icon-button order-button" data-action="up" aria-label="Move '+esc(spot.name)+' up" title="Move up"'+(index===0?' disabled':'')+'>'+icon('up')+'</button><button class="icon-button order-button" data-action="down" aria-label="Move '+esc(spot.name)+' down" title="Move down"'+(index===rotation.entries.length-1?' disabled':'')+'>'+icon('down')+'</button><button class="icon-button" data-action="edit-general" aria-label="Edit '+esc(spot.name)+' in General" title="Edit in General">'+icon('edit')+'</button>':'';
 const add=generalView()?'<button class="ore-trigger add-ore" data-action="ore" aria-label="Add ore to '+esc(spot.name)+'" aria-haspopup="listbox" aria-expanded="false"'+(spot.ores.length===ORES.length?' disabled':'')+'>'+icon('plus')+icon('chevron')+'</button>':'';
 return '<div class="spot-row '+(rotation?'rotation-row':'general-row')+(spot.completed?' is-complete':'')+'" data-record="'+spot.id+'"'+(rotation?' data-entry="'+spot.id+'"':'')+'>'+
  (rotation?'<button class="drag-handle" draggable="true" data-drag="'+spot.id+'" aria-label="Reorder '+esc(spot.name)+'" title="Drag to reorder">'+icon('drag')+'</button><input class="completion-check" type="checkbox" data-field="completed"'+(spot.completed?' checked':'')+' aria-label="Mark '+esc(spot.name)+' as mined">':'')+
  '<div class="spot-identity">'+identity+'</div><div class="spot-ores">'+spot.ores.map(item=>oreItem(item,spot)).join('')+add+'</div><div class="row-actions">'+order+'<button class="icon-button danger" data-action="delete-spot" aria-label="'+(rotation?'Remove ':'Delete ')+esc(spot.name)+'" title="'+(rotation?'Remove from rotation':'Delete General spot')+'">'+icon('trash')+'</button></div></div>';
}
function renderSpots(){
 const rotation=currentRotation(),city=selectedCity(),name=rotation?.name||(generalView()?city?.name:'')||'';
 $('.spot-workspace').setAttribute('data-city-category',generalView()?(city?.category||'custom'):'custom');
 $('#scope-name').value=name;$('#scope-name').disabled=!name;$('#scope-name').setAttribute('aria-label',rotation?'Rotation name':'Location name');
 $('#duplicate-rotation').hidden=!rotation;$('#delete-scope').disabled=!name;$('#delete-scope').hidden=!rotation&&isFixedCity(city);
 $('#delete-scope').setAttribute('aria-label',rotation?'Delete rotation':'Delete location');$('#delete-scope').title=rotation?'Delete rotation':'Delete location';
 $('#add-spot').hidden=!generalView()||Boolean(city?.archived);$('#add-spot').disabled=!city;$('#edit-scope').disabled=!name;
 $('#toggle-scope-city').hidden=!generalView()||!city;$('#toggle-scope-city').setAttribute('data-toggle-city',city?.id||'');
 const rows=currentRows().filter(item=>(rotation||item.location.id===city?.id)&&matchesStatus(item.spot)&&matchesSpot(item.spot,item.location.name));
 if(rotation){
  const groups=[];for(const item of rows){let group=groups.at(-1);if(group?.city.id!==item.location.id){group={city:item.location,items:[]};groups.push(group);}group.items.push(item.spot);}
  for(const id of rotation.locationIds){
   const member=state.locations.find(location=>location.id===id);
   if(!member||groups.some(group=>group.city.id===id)||rotation.entries.some(entry=>getSpot(state,entry.spotId).locationId===id))continue;
   if(state.settings.filter==='all'&&(!query.trim()||member.name.toLowerCase().includes(query.trim().toLowerCase())))groups.push({city:member,items:[]});
  }
  $('#spot-list').innerHTML=groups.map(({city,items})=>{
   const available=state.spots.filter(spot=>spot.locationId===city.id&&!rotation.entries.some(entry=>entry.spotId===spot.id));
   const add=dropdown('<select class="rotation-add-spot" data-select-general-spot="'+city.id+'" aria-label="Add General spot from '+esc(city.name)+'"'+(!available.length||city.archived?' disabled':'')+'><option value="">Add spot...</option>'+available.map(spot=>'<option value="'+spot.id+'">'+esc(spot.name)+'</option>').join('')+'</select>','Add spot...',city.category);
   return '<section class="route-city" data-city-category="'+(city.category||'custom')+'" data-city-group="'+city.id+'"><div class="route-city-head"><button class="city-section-header" data-toggle-city="'+city.id+'" aria-expanded="'+city.open+'">'+icon('chevron')+'<span>'+esc(city.name)+'</span><span class="group-count">'+items.filter(spot=>spot.completed).length+'/'+items.length+'</span></button><div class="city-route-tools">'+add+'<button class="icon-button danger" data-remove-rotation-city="'+city.id+'" aria-label="Remove '+esc(city.name)+' from rotation" title="Remove city from rotation">'+icon('trash')+'</button></div></div><div class="city-content" data-city-content="'+city.id+'"><div class="city-content-inner">'+items.map(spot=>row(spot,rotation.entries.findIndex(entry=>entry.id===spot.id))).join('')+'</div></div></section>';
  }).join('');
 }else $('#spot-list').innerHTML=rows.map(item=>row(item.spot,0)).join('');
 $('#spot-list').className=rotation?'rotation-list':'general-list';
 $('#no-results').hidden=!((query.trim()||state.settings.filter!=='all'||state.settings.withSpots)&&!rows.length&&!$('#spot-list').children.length);
 $('#route-end').hidden=!rotation||rotation.entries.length<2;
 $('#rotation-picker').hidden=!rotation;
 $('#add-location').hidden=!generalView();if(!generalView())$('#location-form').hidden=true;
 $('#rotation-city-controls').hidden=!rotation;
 const availableCities=rotation?visibleCities(state).filter(location=>!rotation.locationIds.includes(location.id)).sort((a,b)=>a.name.localeCompare(b.name,'en')):[];
 $('#rotation-city-select').innerHTML='<option value="">Add city...</option>'+availableCities.map(location=>'<option data-city-category="'+(location.category||'custom')+'" value="'+location.id+'">'+esc(location.name)+'</option>').join('');
 $('#rotation-city-select').value='';$('#rotation-city-select').disabled=!availableCities.length;
 if(rotation){
  $('#picker-city-name').textContent=city?.name||'General';$('#picker-city-name').setAttribute('data-city-category',city?.category||'custom');
  const included=city&&rotation.locationIds.includes(city.id);
  $('#add-selected-city').disabled=!city||city.archived||included;$('#add-selected-city').title=included?'City already included':'Add city to rotation';
  $('#add-selected-city').setAttribute('aria-label','Add '+(city?.name||'city')+' to '+rotation.name);
  $('#picker-spots').innerHTML=state.spots.filter(spot=>spot.locationId===city?.id&&matchesSpot({name:spot.name,ores:spot.ores.map(ore=>({ore}))},city.name)).map(spot=>{
   const added=rotation.entries.some(entry=>entry.spotId===spot.id);
   return '<button class="picker-spot" data-add-to-rotation="'+spot.id+'" aria-label="Add '+esc(spot.name)+' to '+esc(rotation.name)+'"'+(added||city.archived?' disabled':'')+'><span>'+esc(spot.name)+'</span><span class="picker-ores">'+spot.ores.map(ore=>sprite(ORE_MAP.get(ore))).join('')+'</span>'+icon(added?'chevron':'plus')+'</button>';
  }).join('');
 }
}
function renderHistory(){
  $('#history-count').textContent=state.history.length;$('#export-history').disabled=!state.history.length;
  const format=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
  $('#history-list').innerHTML=[...state.history].sort((a,b)=>b.savedAt.localeCompare(a.savedAt)).map(entry=>{
    const total=Object.values(entry.quantities).reduce((a,b)=>a+b,0);
    return '<article class="session" data-session="'+entry.id+'"><details><summary>'+icon('chevron')+'<time datetime="'+entry.savedAt+'">'+format.format(new Date(entry.savedAt))+'</time>'+(entry.rotationName?'<span class="session-source">'+esc(entry.rotationName)+'</span>':'')+'<strong>'+number(total)+' ores</strong></summary><div class="session-ores">'+ORES.filter(ore=>entry.quantities[ore.id]>0).map(ore=>'<div>'+sprite(ore)+'<span>'+ore.name+'</span><strong>'+number(entry.quantities[ore.id])+'</strong></div>').join('')+'</div></details><button class="icon-button danger delete-session" data-delete-session="'+entry.id+'" aria-label="Delete session from '+format.format(new Date(entry.savedAt))+'" title="Delete session">'+icon('trash')+'</button></article>';
  }).join('');
}
function render(){
  closeOreMenu(false);closeSelectMenu(false);dragged=null;
  document.body.classList.toggle('compact',state.settings.compact);
  $('#compact').checked=state.settings.compact;$('#with-spots').checked=state.settings.withSpots;
  $('#mining-view').hidden=historyVisible;$('#history-view').hidden=!historyVisible;
  document.querySelectorAll('[data-filter]').forEach(button=>button.setAttribute('aria-pressed',button.dataset.filter===state.settings.filter));
  $('.filter-tabs').hidden=generalView();
  $('#rotation-tabs').innerHTML='<button data-view-general="true" aria-pressed="'+generalView()+'">General</button>'+state.rotations.map(rotation=>'<button data-select-rotation="'+rotation.id+'" aria-pressed="'+(!generalView()&&state.activeRotationId===rotation.id)+'" title="'+esc(rotation.name)+'">'+esc(rotation.name)+'</button>').join('');
  renderCities();renderSpots();syncSelectTriggers();updateSummary();updateCityExpansion();applyCityMenu();if(historyVisible)renderHistory();
}
function closeOreMenu(restoreFocus=true){
  const button=oreTarget?.button;if(button?.isConnected)button.setAttribute('aria-expanded','false');
  $('#ore-menu').classList.toggle('is-open',false);$('#ore-menu').setAttribute('aria-hidden','true');$('#ore-menu').setAttribute('inert','');oreTarget=null;if(restoreFocus&&button?.isConnected)button.focus();
}
function showOreMenu(button,spot){
  if(oreTarget?.recordId===spot.id){closeOreMenu();return;}
  closeOreMenu(false);oreTarget={button,recordId:spot.id};
  closeSelectMenu(false);
  const menu=$('#ore-menu');
  menu.innerHTML=ORES.map(ore=>{const selected=spot.ores.some(item=>item.ore===ore.id);return '<button class="ore-option" role="option" data-pick-ore="'+ore.id+'" aria-selected="'+selected+'"'+(selected?' disabled':'')+'>'+sprite(ore)+'<span>'+ore.name+'</span></button>';}).join('');
  menu.hidden=false;menu.setAttribute('data-city-category',selectedCity()?.category||'custom');menu.removeAttribute('inert');menu.setAttribute('aria-hidden','false');button.setAttribute('aria-expanded','true');
  const rect=button.getBoundingClientRect(),height=Math.min(360,innerHeight-24);
  menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-242))+'px';menu.style.maxHeight=height+'px';
  const actual=Math.min(menu.scrollHeight+2,height);
  menu.style.top=(innerHeight-rect.bottom-12>=actual?rect.bottom+4:Math.max(8,rect.top-actual-4))+'px';
  menu.getBoundingClientRect();menu.classList.toggle('is-open',true);
  [...menu.querySelectorAll('.ore-option')].find(option=>!option.disabled)?.focus();
}
function focusSpot(id){
  const input=$('[data-record="'+id+'"] .spot-name');if(input){input.focus();input.select();}else $('[data-record="'+id+'"] .completion-check')?.focus();
}
function syncSelectTriggers(){
 document.querySelectorAll('.select-control').forEach(control=>{
  const select=control.querySelector('select'),button=control.querySelector('[data-select-trigger]');
  button.disabled=select.disabled;
  const options=[...select.querySelectorAll('option')],selected=options.find(option=>option.value===select.value)||options.find(option=>option.getAttribute('selected')!==null)||options[0];
  if(selected)button.querySelector('span').textContent=selected.textContent;
 });
}
function closeSelectMenu(restoreFocus=true){
 const button=selectTarget?.button,menu=$('#select-menu');
 if(button?.isConnected)button.setAttribute('aria-expanded','false');
 menu.classList.toggle('is-open',false);menu.setAttribute('aria-hidden','true');menu.setAttribute('inert','');selectTarget=null;
 if(restoreFocus&&button?.isConnected)button.focus();
}
function showSelectMenu(button){
 if(button.disabled)return;
 if(selectTarget?.button===button){closeSelectMenu();return;}
 closeSelectMenu(false);closeOreMenu(false);
 const select=button.closest('.select-control').querySelector('select'),menu=$('#select-menu');
 selectTarget={button,select};
 const category=button.closest('[data-city-category]')?.dataset.cityCategory||'custom';
 menu.setAttribute('data-city-category',category);menu.setAttribute('aria-label',button.getAttribute('aria-label'));
 menu.innerHTML=[...select.querySelectorAll('option')].filter(option=>option.value).map(option=>'<button type="button" class="select-option" role="option" data-select-value="'+esc(option.value)+'" data-city-category="'+(option.dataset.cityCategory||category)+'" aria-selected="'+(option.value===select.value)+'"'+(option.disabled?' disabled':'')+'>'+esc(option.textContent)+'</button>').join('');
 menu.hidden=false;menu.removeAttribute('inert');menu.setAttribute('aria-hidden','false');button.setAttribute('aria-expanded','true');
 const rect=button.getBoundingClientRect(),width=Math.min(Math.max(210,rect.width),innerWidth-16),height=Math.min(344,innerHeight-24);
 menu.style.width=width+'px';menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-width-8))+'px';menu.style.maxHeight=height+'px';
 const actual=Math.min(menu.scrollHeight+2,height);
 menu.style.top=(innerHeight-rect.bottom-12>=actual?rect.bottom+4:Math.max(8,rect.top-actual-4))+'px';
 menu.getBoundingClientRect();menu.classList.toggle('is-open',true);
 const options=[...menu.querySelectorAll('[data-select-value]')].filter(option=>!option.disabled);
 (options.find(option=>option.getAttribute('aria-selected')==='true')||options[0])?.focus({preventScroll:true});
}
$('#select-menu').addEventListener('click',event=>{
 const option=event.target.closest('[data-select-value]');if(!option||option.disabled||!selectTarget)return;
 const select=selectTarget.select;select.value=option.dataset.selectValue;closeSelectMenu(false);
 select.dispatchEvent(new Event('change',{bubbles:true}));
});
$('#select-menu').addEventListener('keydown',event=>{
 const options=[...$('#select-menu').querySelectorAll('[data-select-value]')].filter(option=>!option.disabled),index=options.indexOf(document.activeElement);
 if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)&&options.length){
  event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?options.length-1:(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next].focus();
 }
 if(event.key==='Escape'){event.preventDefault();closeSelectMenu();}
 if(event.key==='Tab')closeSelectMenu(false);
});
function animateCitySelection(){
 const panel=$('.spot-workspace');panel.classList.toggle('city-selection-transition',false);panel.getBoundingClientRect();panel.classList.toggle('city-selection-transition',true);
}
function moveByButton(spot,delta){
  const entries=activeRotation(state)?.entries;if(!entries)return;
  const index=entries.findIndex(entry=>entry.id===spot.id),target=entries[index+delta];if(!target)return;
  commit(null,()=>moveRotationSpot(state,spot.id,target.id,delta>0));
  $('[data-drag="'+spot.id+'"]')?.focus();
}
$('#spot-list').addEventListener('click',async event=>{
 const button=event.target.closest('[data-action]');if(!button)return;const spot=findRecord(button);if(!spot)return;
 switch(button.dataset.action){
  case 'ore':if(generalView())showOreMenu(button,spot);break;
  case 'remove-ore':if(generalView())commit('Ore type removed.',()=>setGeneralOres(state,spot.spotId,spot.definition.ores.filter(ore=>ore!==button.dataset.ore)));break;
  case 'delete-spot':{
   if(generalView()){
    const used=spotUsage(state,spot.spotId);
    if(used&&!await confirmAction('Delete '+spot.name+'?','This General spot is used in '+used+' rotation(s). Remove it from General and those rotations? Collected totals and saved sessions are kept.','Delete spot'))return;
    commit('General spot deleted.',()=>deleteGeneralSpot(state,spot.spotId,true));
   }else if(canTrack())commit('Spot removed from rotation.',()=>removeRotationSpot(state,spot.id));
   break;
  }
  case 'edit-general':state.settings.view='general';state.settings.selectedLocationId=spot.locationId;query='';$('#search').value='';state.settings.filter='all';persist();render();focusSpot(spot.spotId);break;
  case 'up':if(canTrack())moveByButton(spot,-1);break;
  case 'down':if(canTrack())moveByButton(spot,1);break;
 }
});
$('#spot-list').addEventListener('input',event=>{
 const spot=findRecord(event.target);if(!spot)return;
 if(event.target.dataset.field==='name'&&generalView()){
  if(event.target.value.trim())spot.definition.name=event.target.value.trim();persist();
 }
 if(event.target.dataset.field==='quantity'&&canTrack()){
  const quantity=parseQuantity(event.target.value);event.target.setCustomValidity(quantity===null?'Enter a whole number of zero or more.':'');
  if(quantity!==null){try{setEntryQuantity(state,spot.id,event.target.dataset.ore,quantity);persist();updateSummary();}catch(error){event.target.setCustomValidity(error.message);}}
 }
});
$('#spot-list').addEventListener('change',event=>{
 const spot=findRecord(event.target);if(!spot)return;
 if(event.target.dataset.field==='completed'&&canTrack()){
  spot.entry.completed=event.target.checked;persist();
  if(state.settings.filter!=='all')render();else{event.target.closest('.spot-row').classList.toggle('is-complete',spot.entry.completed);updateSummary();}
 }
 if(event.target.dataset.field==='city'&&generalView()){moveGeneralSpot(state,spot.spotId,event.target.value);persist();render();}
});
$('#spot-list').addEventListener('focusout',event=>{
 const spot=findRecord(event.target);if(!spot)return;
 if(event.target.dataset.field==='name'&&generalView())event.target.value=spot.definition.name;
 if(event.target.dataset.field==='quantity'&&spot.entry){event.target.value=spot.entry.quantities[event.target.dataset.ore];event.target.setCustomValidity('');}
});
$('#spot-list').addEventListener('keydown',event=>{
 const spot=findRecord(event.target);if(!spot)return;
 if(event.target.matches('.spot-name')&&event.key==='Enter'){event.preventDefault();event.target.closest('.spot-row').querySelector('.ore-trigger')?.focus();}
 if(event.target.matches('.spot-name')&&event.key==='Escape'){event.target.value=spot.definition.name;event.target.blur();}
 if(event.target.matches('.ore-trigger')&&event.key==='ArrowDown'&&generalView()){event.preventDefault();showOreMenu(event.target,spot);}
 if(event.target.matches('.drag-handle')&&event.altKey&&canTrack()&&['ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();moveByButton(spot,event.key==='ArrowUp'?-1:1);}
});
$('#ore-menu').addEventListener('click',event=>{
 const button=event.target.closest('[data-pick-ore]');if(!generalView()||!button||button.disabled||!oreTarget)return;
 const id=oreTarget.recordId,definition=getSpot(state,id);if(!definition||definition.ores.includes(button.dataset.pickOre))return;
 commit(null,()=>setGeneralOres(state,id,[...definition.ores,button.dataset.pickOre]));
 $('[data-record="'+id+'"] .ore-trigger')?.focus();
});
$('#ore-menu').addEventListener('keydown',event=>{
  const options=[...$('#ore-menu').querySelectorAll('.ore-option')].filter(option=>!option.disabled),index=options.indexOf(document.activeElement);
  if(!options.length)return;
  if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
    event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?options.length-1:(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next].focus();
  }
  if(event.key==='Escape'){event.preventDefault();closeOreMenu();}
  if(event.key==='Tab')closeOreMenu(false);
});
function clearDragMarkers(){
  document.querySelectorAll('.spot-row').forEach(row=>{row.classList.toggle('drop-before',false);row.classList.toggle('drop-after',false);row.classList.toggle('dragging',false);});
  $('#route-end').classList.toggle('drop-after',false);
}
$('#spot-list').addEventListener('dragstart',event=>{
  const handle=event.target.closest('[data-drag]');if(!handle||!activeRotation(state))return;
  dragged={id:handle.dataset.drag,rotationId:state.activeRotationId};
  event.dataTransfer?.setData('text/plain',dragged.id);
  if(event.dataTransfer)event.dataTransfer.effectAllowed='move';
  handle.closest('.spot-row').classList.toggle('dragging',true);
});
$('#spot-list').addEventListener('dragover',event=>{
  const rowElement=event.target.closest('[data-entry]');if(!dragged||dragged.rotationId!==state.activeRotationId||!rowElement||rowElement.dataset.entry===dragged.id)return;
  event.preventDefault();clearDragMarkers();
  const rect=rowElement.getBoundingClientRect(),after=event.clientY>rect.top+rect.height/2;
  rowElement.classList.toggle(after?'drop-after':'drop-before',true);
});
$('#spot-list').addEventListener('drop',event=>{
  const rowElement=event.target.closest('[data-entry]');if(!dragged||dragged.rotationId!==state.activeRotationId||!rowElement)return;
  event.preventDefault();const moving=dragged.id,rect=rowElement.getBoundingClientRect(),after=event.clientY>rect.top+rect.height/2;
  commit(null,()=>moveRotationSpot(state,moving,rowElement.dataset.entry,after));
});
$('#spot-list').addEventListener('dragend',()=>{clearDragMarkers();dragged=null;});
$('#route-end').addEventListener('dragover',event=>{if(dragged){event.preventDefault();clearDragMarkers();$('#route-end').classList.toggle('drop-after',true);}});
$('#route-end').addEventListener('drop',event=>{if(dragged&&dragged.rotationId===state.activeRotationId){event.preventDefault();const id=dragged.id;commit(null,()=>moveRotationSpot(state,id,null));}});
$('#city-grid').addEventListener('click',event=>{
 if(event.detail!==0&&Date.now()<cityClickBlockedUntil){event.preventDefault();return;}
 const toggle=event.target.closest('[data-toggle-city]');if(toggle){toggleCity(toggle.dataset.toggleCity);return;}
 const button=event.target.closest('[data-select-city]');if(!button)return;state.settings.selectedLocationId=button.dataset.selectCity;persist();render();animateCitySelection();
});
function clearCityDrag(){
 document.querySelectorAll('[data-city-tile]').forEach(tile=>{tile.classList.toggle('city-dragging',false);tile.classList.toggle('drop-before',false);tile.classList.toggle('drop-after',false);});
 draggedCity=null;
}
function markCityDrop(tile,y){
 document.querySelectorAll('[data-city-tile]').forEach(item=>{item.classList.toggle('drop-before',false);item.classList.toggle('drop-after',false);});
 if(!tile||tile.dataset.cityTile===draggedCity)return null;
 const rect=tile.getBoundingClientRect(),after=y>rect.top+rect.height/2;
 tile.classList.toggle(after?'drop-after':'drop-before',true);return {id:tile.dataset.cityTile,after};
}
function finishCityMove(id,target,after){
 moveCity(state,id,target,after);persist();clearCityDrag();render();$('[data-drag-city="'+id+'"]')?.focus({preventScroll:true});
}
$('#city-grid').addEventListener('dragstart',event=>{
 const handle=event.target.closest('[data-drag-city]');if(!handle)return;
 closeOreMenu(false);closeSelectMenu(false);draggedCity=handle.dataset.dragCity;
 event.dataTransfer?.setData('text/plain',draggedCity);if(event.dataTransfer)event.dataTransfer.effectAllowed='move';
 handle.closest('[data-city-tile]').classList.toggle('city-dragging',true);
});
$('#city-grid').addEventListener('dragover',event=>{
 const tile=event.target.closest('[data-city-tile]');if(!draggedCity||!tile)return;event.preventDefault();markCityDrop(tile,event.clientY);
});
$('#city-grid').addEventListener('drop',event=>{
 if(!draggedCity)return;event.preventDefault();const target=markCityDrop(event.target.closest('[data-city-tile]'),event.clientY),id=draggedCity;
 if(target)finishCityMove(id,target.id,target.after);else clearCityDrag();
});
$('#city-grid').addEventListener('dragend',clearCityDrag);
$('#city-grid').addEventListener('keydown',event=>{
 const tile=event.target.closest('[data-city-tile]');if(!tile||!event.altKey||!['ArrowUp','ArrowDown'].includes(event.key))return;
 event.preventDefault();const cities=orderedCities(state),index=cities.findIndex(city=>city.id===tile.dataset.cityTile),down=event.key==='ArrowDown',target=cities[index+(down?1:-1)];
 if(target)finishCityMove(tile.dataset.cityTile,target.id,down);
});
$('#city-grid').addEventListener('pointerdown',event=>{
 const tile=event.target.closest('[data-city-tile]');if(!tile||(event.button!==undefined&&event.button!==0))return;
 // Preserve ordinary button clicks. Capture the whole row only after a drag starts.
 if(event.target.closest('[data-drag-city]'))event.preventDefault();
 touchCity={id:tile.dataset.cityTile,pointerId:event.pointerId,startY:event.clientY,moved:false,target:null,handle:tile};
});
$('#city-grid').addEventListener('pointermove',event=>{
 if(!touchCity||event.pointerId!==touchCity.pointerId)return;
 if(!touchCity.moved&&Math.abs(event.clientY-touchCity.startY)<6)return;
 event.preventDefault();
 if(!touchCity.moved){closeOreMenu(false);closeSelectMenu(false);touchCity.handle.setPointerCapture?.(event.pointerId);}
 touchCity.moved=true;draggedCity=touchCity.id;
 touchCity.handle.closest('[data-city-tile]').classList.toggle('city-dragging',true);
 const tile=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-city-tile]');
 touchCity.target=markCityDrop(tile,event.clientY);
 const grid=$('#city-grid'),rect=grid.getBoundingClientRect();
 if(event.clientY<rect.top+34)grid.scrollBy?.(0,-12);else if(event.clientY>rect.bottom-34)grid.scrollBy?.(0,12);
});
$('#city-grid').addEventListener('pointerup',event=>{
 if(!touchCity||event.pointerId!==touchCity.pointerId)return;
 const {id,target,moved}=touchCity;touchCity=null;
 if(moved){event.preventDefault();cityClickBlockedUntil=Date.now()+300;}
 if(moved&&target)finishCityMove(id,target.id,target.after);else clearCityDrag();
});
$('#city-grid').addEventListener('pointercancel',()=>{touchCity=null;clearCityDrag();});
$('#toggle-scope-city').addEventListener('click',()=>{if(generalView()&&selectedCity())toggleCity(selectedCity().id);});
$('#toggle-city-menu').addEventListener('click',()=>{state.settings.cityMenuCollapsed=!state.settings.cityMenuCollapsed;persist();applyCityMenu();});
$('#rotation-city-select').addEventListener('change',event=>{
 if(!canTrack()||!event.target.value)return;const id=event.target.value;
 commit('City added to rotation.',()=>{addRotationCity(state,id);state.settings.selectedLocationId=id;});
});
$('#add-selected-city').addEventListener('click',()=>{if(canTrack()&&selectedCity()&&!selectedCity().archived)commit('City added to rotation.',()=>addRotationCity(state,selectedCity().id));});
$('#spot-list').addEventListener('change',event=>{
 const select=event.target.closest('[data-select-general-spot]');if(!canTrack()||!select||!select.value)return;
 const entry=addRotationSpot(state,select.dataset.selectGeneralSpot,select.value);persist();render();focusSpot(entry.id);
});
$('#spot-list').addEventListener('click',event=>{
 const button=event.target.closest('[data-remove-rotation-city]');if(canTrack()&&button)commit('City removed from rotation.',()=>removeRotationCity(state,button.dataset.removeRotationCity));
});
$('#spot-list').addEventListener('click',event=>{const button=event.target.closest('[data-toggle-city]');if(button)toggleCity(button.dataset.toggleCity);});
$('#rotation-tabs').addEventListener('click',event=>{
 if(event.target.closest('[data-view-general]')){state.settings.view='general';state.settings.filter='all';persist();render();return;}
 const button=event.target.closest('[data-select-rotation]');if(!button)return;
 if(!state.rotations.some(r=>r.id===button.dataset.selectRotation))return;
 state.activeRotationId=button.dataset.selectRotation;state.settings.view='rotation';state.settings.filter='all';persist();render();
});
$('#add-rotation').addEventListener('click',()=>{commit('Rotation created.',()=>{createRotation(state);state.settings.filter='all';});$('#scope-name').focus();$('#scope-name').select();});
$('#duplicate-rotation').addEventListener('click',()=>{if(currentRotation())commit('Rotation duplicated.',()=>duplicateRotation(state,state.activeRotationId));});
$('#picker-spots').addEventListener('click',event=>{
 const button=event.target.closest('[data-add-to-rotation]');if(!canTrack()||!button||button.disabled||!selectedCity())return;
 const entry=addRotationSpot(state,selectedCity().id,button.dataset.addToRotation);persist();render();focusSpot(entry.id);
});
$('#scope-name').addEventListener('input',event=>{
 const target=currentRotation()||selectedCity(),name=event.target.value.trim();if(!target)return;
 const peers=currentRotation()?state.rotations:state.locations;
 const error=!name?'Enter a name.':peers.some(item=>item.id!==target.id&&item.name.toLowerCase()===name.toLowerCase())?'This name already exists.':'';
 event.target.setCustomValidity(error);if(error)return;target.name=name;persist();
});
$('#scope-name').addEventListener('focusout',()=>{
 const target=currentRotation()||selectedCity();$('#scope-name').setCustomValidity('');$('#scope-name').value=target?.name||'';
 document.querySelectorAll('[data-select-rotation]').forEach(button=>{const rotation=state.rotations.find(r=>r.id===button.dataset.selectRotation);if(rotation){button.textContent=rotation.name;button.title=rotation.name;}});
 document.querySelectorAll('[data-select-city]').forEach(button=>{const city=state.locations.find(l=>l.id===button.dataset.selectCity);if(city){button.querySelector('span').textContent=city.name;button.title=city.name;}});
 $('#picker-city-name').textContent=selectedCity()?.name||'General';
});
$('#scope-name').addEventListener('keydown',event=>{if(['Enter','Escape'].includes(event.key)){event.preventDefault();event.target.blur();}});
$('#edit-scope').addEventListener('click',()=>{$('#scope-name').focus();$('#scope-name').select();});
$('#delete-scope').addEventListener('click',async()=>{
 const rotation=currentRotation(),city=selectedCity(),target=rotation||city;if(!target)return;
 if(!rotation&&isFixedCity(city))return;
 const count=rotation?rotation.entries.length:state.spots.filter(s=>s.locationId===city.id).length;
 if((count||(rotation&&collectionSummary(state).total))&&!await confirmAction('Delete '+target.name+'?',rotation?'Remove this rotation and its progress? General spots are kept.':'Delete this city and its General spots, including their rotation references? Collected totals and saved sessions are kept.','Delete'))return;
 commit(rotation?'Rotation deleted.':'City deleted.',()=>{
  if(rotation){state.rotations=state.rotations.filter(r=>r.id!==rotation.id);state.activeRotationId=state.rotations[0]?.id??null;state.settings.view=state.activeRotationId?'rotation':'general';}
  else deleteGeneralCity(state,city.id,true);
 });
});
$('#add-spot').addEventListener('click',()=>{
 const city=selectedCity();if(!generalView()||!city)return;
 const spot=addGeneralSpot(state,city.id);query='';$('#search').value='';state.settings.filter='all';persist();render();focusSpot(spot.id);
});
$('#search').addEventListener('input',event=>{query=event.target.value;render();});
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{state.settings.filter=button.dataset.filter;persist();render();}));
$('#with-spots').addEventListener('change',event=>{state.settings.withSpots=event.target.checked;persist();render();});
$('#compact').addEventListener('change',event=>{state.settings.compact=event.target.checked;persist();render();});
$('#clear-filters').addEventListener('click',()=>{query='';$('#search').value='';state.settings.filter='all';state.settings.withSpots=false;persist();render();});
$('#add-location').addEventListener('click',()=>{if(generalView()){$('#location-form').hidden=false;$('#new-location').focus();}});
$('#cancel-location').addEventListener('click',()=>{$('#location-form').hidden=true;$('#location-error').textContent='';});
$('#new-location').addEventListener('input',()=>$('#location-error').textContent='');
$('#location-form').addEventListener('submit',event=>{
  event.preventDefault();if(!generalView())return;const name=$('#new-location').value.trim();
  if(!name||state.locations.some(city=>city.name.toLowerCase()===name.toLowerCase())){$('#location-error').textContent=name?'This location already exists.':'Enter a location name.';return;}
  commit('Location added.',()=>{
    const city={id:uid(),name,open:true,systemKey:null,category:null,archived:false};state.locations.push(city);state.settings.cityOrder.push(city.id);state.settings.selectedLocationId=city.id;state.settings.withSpots=false;state.settings.filter='all';query='';$('#search').value='';
  });
  $('#location-form').hidden=true;$('#new-location').value='';$('#add-spot').focus();
});
$('#reset').addEventListener('click',async()=>{
  if(!canTrack())return;
  if(await confirmAction('Reset '+(activeRotation(state)?.name||'mining progress')+'?','Reset collected quantities and completed spots in this view? Saved sessions are kept.','Reset progress'))commit('Progress reset.',()=>state=resetProgress(state));
});
$('#undo').addEventListener('click',()=>{if(undoState){state=undoState;undoState=null;persist();render();$('#toast').hidden=true;}});
$('#dismiss-toast').addEventListener('click',()=>{$('#toast').hidden=true;undoState=null;});
function download(text,filename){
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('#export').addEventListener('click',()=>{download(serializeBackup(state),'medivia-mining-backup-'+new Date().toISOString().slice(0,10)+'.json');$('.tools').open=false;notify('Backup exported.');});
$('#import').addEventListener('click',()=>{$('.tools').open=false;$('#backup-file').click();});
$('#backup-file').addEventListener('change',async event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{
    const imported=parseImport(await file.text());
    if(imported.kind==='history'){
      if(storageBlocked)throw new Error('Import a full backup first.');
      const merged=clone(state),added=mergeHistory(merged,imported.history);if(!added){notify('History already up to date.');return;}
      commit(added+' sessions imported.',()=>{state=merged;historyVisible=true;});
    }else{
      if(!await confirmAction('Import backup?','Replace current data, rotations and saved sessions with this backup?','Import backup'))return;
      storageBlocked=false;commit('Backup imported.',()=>{state=imported.data;query='';$('#search').value='';});
    }
  }catch(error){notify('Import failed: '+error.message);}
});
// Mining levels verified against https://wiki.medivia.online/Mining (revision 106280).
$('#ore-palette').innerHTML=ORES.map(ore=>'<button class="palette-ore" data-collect="'+ore.id+'" aria-label="Collect one '+ore.name+'. Mining level '+ore.miningLevel+'" aria-describedby="ore-tooltip">'+sprite(ore).replace(' title="Sprite unavailable on the Mining Wiki"','')+'<span>'+ore.name.replace(' Ore','')+'</span></button>').join('');
let tooltipOre=null;
function hideMiningTooltip(){tooltipOre=null;$('#ore-tooltip').classList.toggle('is-visible',false);$('#ore-tooltip').setAttribute('aria-hidden','true');}
function showMiningTooltip(button){
 const ore=ORE_MAP.get(button.dataset.collect);if(!ore)return;
 tooltipOre=ore.id;const tooltip=$('#ore-tooltip'),rect=button.getBoundingClientRect();
 tooltip.textContent='Mining level '+ore.miningLevel;
 tooltip.style.left=Math.max(8,Math.min(rect.left+rect.width/2-64,innerWidth-136))+'px';
 tooltip.style.top=(rect.top>=40?rect.top-34:Math.min(innerHeight-40,rect.bottom+6))+'px';
 tooltip.setAttribute('aria-hidden','false');tooltip.classList.toggle('is-visible',true);
}
$('#ore-palette').addEventListener('pointerover',event=>{if(event.pointerType==='touch')return;const button=event.target.closest('[data-collect]');if(button&&tooltipOre!==button.dataset.collect)showMiningTooltip(button);});
$('#ore-palette').addEventListener('pointerout',event=>{const button=event.target.closest('[data-collect]');if(button&&!button.contains(event.relatedTarget))hideMiningTooltip();});
$('#ore-palette').addEventListener('focusin',event=>{const button=event.target.closest('[data-collect]');if(button)showMiningTooltip(button);});
$('#ore-palette').addEventListener('focusout',()=>hideMiningTooltip());
$('#ore-palette').addEventListener('click',event=>{
  const button=event.target.closest('[data-collect]');if(!canTrack()||!button)return;
  try{adjustCollection(state,button.dataset.collect,1);persist();updateSummary();}catch(error){notify(error.message);}
});
$('#collected-ores').addEventListener('click',event=>{
  const button=event.target.closest('[data-adjust]');if(!canTrack()||!button)return;
  try{
    adjustCollection(state,button.dataset.collectionOre,Number(button.dataset.adjust));
    document.querySelectorAll('[data-record] [data-field=quantity]').forEach(input=>{
      const spot=findRecord(input);input.value=spot.ores.find(item=>item.ore===input.dataset.ore).quantity;
    });
    persist();updateSummary();
  }catch(error){notify(error.message);}
});
$('#save-session').addEventListener('click',()=>{if(canTrack()&&collectionSummary(state).total)commit('Session saved.',()=>saveSession(state));});
$('#show-history').addEventListener('click',()=>{historyVisible=true;$('.tools').open=false;render();$('#close-history').focus();});
$('#close-history').addEventListener('click',()=>{historyVisible=false;render();$('.tools summary').focus();});
$('#history-list').addEventListener('click',event=>{
  const button=event.target.closest('[data-delete-session]');if(button)commit('Session deleted.',()=>state.history=state.history.filter(entry=>entry.id!==button.dataset.deleteSession));
});
$('#export-history').addEventListener('click',()=>{download(serializeHistory(state),'medivia-mining-history-'+new Date().toISOString().slice(0,10)+'.json');notify('History exported.');});
$('#copy-link').addEventListener('click',async()=>{
  $('.tools').open=false;
  if(!['http:','https:'].includes(location.protocol)||['localhost','127.0.0.1','::1','[::1]'].includes(location.hostname)){notify('No public link - preview only.');return;}
  const address=location.origin+location.pathname;
  try{await navigator.clipboard.writeText(address);notify('Link copied.');}
  catch{
    const input=document.createElement('textarea');input.value=address;input.setAttribute('readonly','');input.className='clipboard-fallback';document.body.append(input);input.select();
    try{notify(document.execCommand('copy')?'Link copied.':'Clipboard unavailable.');}catch{notify('Clipboard unavailable.');}finally{input.remove();}
  }
});
document.addEventListener('click',event=>{
  const trigger=event.target.closest('[data-select-trigger]');if(trigger){showSelectMenu(trigger);return;}
  if(selectTarget&&!event.target.closest('#select-menu'))closeSelectMenu(false);
  if(oreTarget&&!event.target.closest('#ore-menu,.ore-trigger'))closeOreMenu(false);
  if($('.tools').open&&!$('.tools').contains(event.target))$('.tools').open=false;
});
document.addEventListener('keydown',event=>{
 const trigger=event.target.closest('[data-select-trigger]');if(trigger&&event.key==='ArrowDown'){event.preventDefault();showSelectMenu(trigger);}
 if(event.key==='Escape'){$('.tools').open=false;if(oreTarget)closeOreMenu();if(selectTarget)closeSelectMenu();hideMiningTooltip();}
});
addEventListener('resize',()=>{closeOreMenu(false);closeSelectMenu(false);hideMiningTooltip();});
addEventListener('scroll',event=>{if(oreTarget&&!$('#ore-menu').contains(event.target))closeOreMenu(false);if(selectTarget&&!$('#select-menu').contains(event.target))closeSelectMenu(false);if(tooltipOre)hideMiningTooltip();},true);
addEventListener('storage',event=>{
  if(event.key!==STORAGE_KEY||!event.newValue)return;
  try{state=validateState(JSON.parse(event.newValue));storageBlocked=false;undoState=null;$('#undo').hidden=true;render();notify('Updated from another tab.');}catch{notify('Another tab saved unreadable data. Export a backup of this session.');}
});
render();if(migrated)persist(false);
