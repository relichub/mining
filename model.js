export const STORAGE_KEY = 'medivia-mining-tracker:v1';
export const APP_ID = 'medivia-mining-tracker';
export const ORES = [
  ['copper', 'Copper Ore', 'copper.webp'],
  ['silver', 'Silver Ore', 'silver.webp'],
  ['phenakite', 'Phenakite Ore', 'phenakite.webp'],
  ['chalcopyrite', 'Chalcopyrite Ore', 'chalcopyrite.webp'],
  ['vanadinite', 'Vanadinite Ore', 'vanadinite.webp'],
  ['bornite', 'Bornite Ore', 'bornite.webp'],
  ['wolframite', 'Wolframite Ore', 'wolframite.webp'],
  ['gold', 'Gold Ore', 'gold.webp'],
  ['carnotite', 'Carnotite Ore', 'carnotite.webp'],
  ['heliodor', 'Heliodor Ore', 'heliodor.webp'],
  ['meteorite', 'Meteorite Ore', 'meteorite.webp'],
  ['hellstone', 'Hellstone Ore', 'hellstone.gif'],
  ['voidsteel', 'Voidsteel Ore', null],
  ['luminite', 'Luminite Ore', null],
].map(([id, name, sprite], index) => ({id, name, sprite, miningLevel: [10,15,20,25,30,35,40,45,50,60,70,85,90,100][index]}));
export const ORE_MAP = new Map(ORES.map(ore => [ore.id, ore]));
// Standard locations retain stable identities even when their display names change.
const LEGACY_DEFAULTS=['Abukir','Arak','Belvez','Cirone','Coldridge','Dynahall','Eschen','Falcon','Foreign Lands','Forgula','Garrogat','Holdangraff','Icenhaal','Louserett','Luana','Lucindel','Mauren','Mejborn','Mittenhoff','Neve',"Nordag's Isle",'Novus','Osaris','Sanctrum','Shakir','Sheol','Stonehome','Thoris','Vilias','Vindia','Winterbay','Yehsha'];
const FREE_NAMES=new Set(['Arak','Belvez','Dynahall','Eschen','Holdangraff','Louserett','Lucindel','Mauren','Mejborn','Mittenhoff','Neve','Thoris','Vilias','Vindia','Winterbay']);
const SPECIAL_NAMES=new Set(['Sanctum','Elunor','Falcon','Sheol']);
const cityKey=name=>name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const standardName=name=>name==='Sanctrum'?'Sanctum':name.toLowerCase()==='eleonore'?'Elunor':name;
const retiredName=name=>['novus','nordag island',"nordag's isle","nordag's island",'nordag isle'].includes(name.toLowerCase());
const STANDARD_CITIES=LEGACY_DEFAULTS.filter(name=>!retiredName(name)).map(name=>{
 const display=standardName(name);return {id:'location-'+LEGACY_DEFAULTS.indexOf(name),name:display,systemKey:cityKey(display),category:SPECIAL_NAMES.has(display)?'special':FREE_NAMES.has(display)?'free':'premium',archived:false};
});
STANDARD_CITIES.push({id:'location-eleonore',name:'Elunor',systemKey:'eleonore',category:'special',archived:false});
export const LOCATIONS=STANDARD_CITIES.map(city=>city.name).sort((a,b)=>a.localeCompare(b,'en'));
const STANDARD_BY_KEY=new Map(STANDARD_CITIES.map(city=>[city.systemKey,city]));
const STANDARD_BY_ID=new Map(STANDARD_CITIES.map(city=>[city.id,city]));
const RETIRED_BY_ID=new Map([['location-20','retired-nordag'],['location-21','retired-novus']]);
export const visibleCities=state=>state.locations.filter(city=>!city.archived);
function cityOrder(locations, saved) {
 const known=new Set(locations.map(city=>city.id)),seen=new Set(),order=[];
 for(const id of Array.isArray(saved)?saved:[])if(known.has(id)&&!seen.has(id)){seen.add(id);order.push(id);}
 for(const city of [...locations].sort((a,b)=>a.name.localeCompare(b.name,'en')))if(!seen.has(city.id))order.push(city.id);
 return order;
}
export function orderedCities(state) {
 const ranks=new Map(cityOrder(state.locations,state.settings.cityOrder).map((id,index)=>[id,index]));
 return visibleCities(state).sort((a,b)=>ranks.get(a.id)-ranks.get(b.id));
}
export function moveCity(state,id,targetId,after=false) {
 const visible=new Set(visibleCities(state).map(city=>city.id));
 if(!visible.has(id)||(targetId!==null&&!visible.has(targetId)))fail('Unknown city.');
 if(id===targetId)return;
 const order=cityOrder(state.locations,state.settings.cityOrder).filter(value=>value!==id);
 const index=targetId===null?order.length:order.indexOf(targetId)+(after?1:0);
 order.splice(index,0,id);state.settings.cityOrder=order;
}
export const isFixedCity=city=>Boolean(city&&(city.systemKey||STANDARD_BY_ID.has(city.id)||RETIRED_BY_ID.has(city.id)));
export const cityCategoryLabel=city=>({free:'Free Account Cities',premium:'Premium Account Cities',special:'Special Locations'}[city.category]||'Custom location');
function normalizeCatalog(input){
 const out=clone(input),previousVersion=input.schemaVersion,seen=new Set();
 for(const city of out.locations){
  const standard=STANDARD_BY_ID.get(city.id)||STANDARD_BY_KEY.get(city.systemKey);
  const retiredKey=RETIRED_BY_ID.get(city.id);
  if(standard){city.systemKey=standard.systemKey;city.category=standard.category;city.archived=false;if(city.name==='Sanctrum')city.name='Sanctum';if(standard.systemKey==='eleonore'&&city.name.toLowerCase()==='eleonore')city.name='Elunor';}
  else if(retiredKey||(previousVersion<5&&retiredName(city.name))){city.systemKey=retiredKey||null;city.category=null;city.archived=true;}
  else{if(city.systemKey&&!['retired-nordag','retired-novus'].includes(city.systemKey))fail('Unknown standard city.');city.systemKey=city.systemKey||null;city.category=null;city.archived=Boolean(city.archived);}
  if(city.systemKey){if(seen.has(city.systemKey))fail('Duplicate standard city.');seen.add(city.systemKey);}
 }
 const used=new Set([...out.locations,...out.spots,...out.rotations,...out.rotations.flatMap(r=>r.entries)].map(record=>record.id));
 for(const standard of STANDARD_CITIES){
  if(seen.has(standard.systemKey))continue;
  const existing=out.locations.find(city=>!city.systemKey&&!city.archived&&standardName(city.name).toLowerCase()===standard.name.toLowerCase());
  if(existing){existing.systemKey=standard.systemKey;existing.category=standard.category;existing.name=standardName(existing.name);}
  else{const id=used.has(standard.id)?uid():standard.id;used.add(id);out.locations.push({...standard,id,open:true});}
  seen.add(standard.systemKey);
 }
 for(const rotation of out.rotations){
  if(previousVersion<5){
   rotation.locationIds=[...new Set(rotation.entries.map(entry=>out.spots.find(spot=>spot.id===entry.spotId)?.locationId).filter(Boolean))];
   const merged=new Map();rotation.entries=rotation.entries.filter(entry=>{
    if(!merged.has(entry.spotId)){merged.set(entry.spotId,entry);return true;}
    const first=merged.get(entry.spotId);first.completed=first.completed&&entry.completed;
    for(const ore of ORES)first.quantities[ore.id]=addCount(first.quantities[ore.id],entry.quantities[ore.id]);return false;
   });
  }
 }
 out.schemaVersion=5;out.settings={...out.settings,cityMenuCollapsed:out.settings?.cityMenuCollapsed===true};return out;
}

export const uid=()=>crypto.randomUUID();
export const clone=value=>JSON.parse(JSON.stringify(value));
export const emptyCounts=()=>Object.fromEntries(ORES.map(ore=>[ore.id,0]));
export function createState(){
 return {schemaVersion:5,locations:STANDARD_CITIES.map(city=>({...city,open:true})),
  spots:[],rotations:[],history:[],activeRotationId:null,
  settings:{view:'general',filter:'all',withSpots:false,compact:true,selectedLocationId:'location-0',cityMenuCollapsed:false,cityOrder:cityOrder(STANDARD_CITIES)}};
}

function fail(message){throw new Error(message);}
function validName(value,context){
  if(typeof value!=='string'||!value.trim()||value.length>160)fail('Invalid '+context+' name.');
  return value.trim();
}
function identifier(value){
  if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(value))fail('Invalid record ID.');
  return value;
}
function addCount(a,b){
  const n=a+b;if(!Number.isSafeInteger(n)||n<0)fail('Quantity is too large.');return n;
}
export function parseQuantity(value){
  const text=String(value).trim();if(!/^\d+$/.test(text))return null;
  const n=Number(text);return Number.isSafeInteger(n)&&n>=0?n:null;
}
export function spotOres(spot){
  return Array.isArray(spot.ores)?spot.ores:[{ore:spot.ore,quantity:spot.quantity}];
}
function validateOres(input){
  if(!Array.isArray(input))fail('Invalid spot ores.');
  const seen=new Set();
  return input.map(item=>{
    if(!item||!ORE_MAP.has(item.ore)||seen.has(item.ore)||!Number.isSafeInteger(item.quantity)||item.quantity<0)fail('Invalid or duplicate spot ore.');
    seen.add(item.ore);return {ore:item.ore,quantity:item.quantity};
  });
}
export function validateCounts(input){
  if(!input||typeof input!=='object'||Array.isArray(input))fail('Invalid ore quantities.');
  if(Object.keys(input).some(key=>!ORE_MAP.has(key)))fail('Unknown ore in backup.');
  const result=emptyCounts();
  for(const ore of ORES){
    if(!Number.isSafeInteger(input[ore.id])||input[ore.id]<0)fail('Invalid ore quantity.');
    result[ore.id]=input[ore.id];
  }
  Object.values(result).reduce(addCount,0);return result;
}
export function validateHistory(input){
  if(!Array.isArray(input))fail('Invalid history.');
  const ids=new Set();
  return input.map(entry=>{
    if(!entry||ids.has(identifier(entry.id)))fail('Invalid or duplicate session ID.');
    if(typeof entry.savedAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(entry.savedAt)||!Number.isFinite(Date.parse(entry.savedAt))||new Date(entry.savedAt).toISOString()!==entry.savedAt)fail('Invalid session date.');
    ids.add(entry.id);
    const out={id:entry.id,savedAt:entry.savedAt,quantities:validateCounts(entry.quantities)};
    if(entry.rotationName!==undefined)out.rotationName=validName(entry.rotationName,'rotation');
    return out;
  });
}
function validateLegacyState(input){
  if(!input||![1,2,3].includes(input.schemaVersion)||!Array.isArray(input.locations))fail('Unsupported backup format.');
  const ids=new Set(),names=new Set();
  const id=value=>{identifier(value);if(ids.has(value))fail('Duplicate record ID.');ids.add(value);return value;};
  const record=spot=>{
    if(!spot||typeof spot.completed!=='boolean')fail('Invalid spot.');
    const ores=input.schemaVersion<3?validateOres([{ore:spot.ore,quantity:spot.quantity}]):validateOres(spot.ores);
    return {id:id(spot.id),name:validName(spot.name,'spot'),ores,completed:spot.completed};
  };
  const locations=input.locations.map(location=>{
    if(!location||!Array.isArray(location.spots)||typeof location.open!=='boolean')fail('Invalid location.');
    const name=validName(location.name,'location'),key=name.toLowerCase();
    if(names.has(key))fail('Duplicate location name.');names.add(key);
    return {id:id(location.id),name,open:location.open,spots:location.spots.map(record)};
  });
  const rotations=[];
  if(input.schemaVersion===3){
    if(!Array.isArray(input.rotations))fail('Invalid rotations.');
    const rotationNames=new Set();
    for(const rotation of input.rotations){
      if(!rotation||!Array.isArray(rotation.entries))fail('Invalid rotation.');
      const name=validName(rotation.name,'rotation');
      if(rotationNames.has(name.toLowerCase()))fail('Duplicate rotation name.');
      rotationNames.add(name.toLowerCase());
      rotations.push({id:id(rotation.id),name,collection:validateCounts(rotation.collection),
        entries:rotation.entries.map(entry=>{
          const out=record(entry);
          return {...out,locationId:identifier(entry.locationId),cityName:validName(entry.cityName,'city'),
            sourceSpotId:entry.sourceSpotId===null?null:identifier(entry.sourceSpotId)};
        })});
    }
  }
  const activeRotationId=input.schemaVersion===3?input.activeRotationId:null;
  if(activeRotationId!==null&&!rotations.some(r=>r.id===activeRotationId))fail('Unknown active rotation.');
  const source=input.settings||{};
  const result={schemaVersion:3,locations,rotations,activeRotationId,
    collection:input.schemaVersion===1?emptyCounts():validateCounts(input.collection),
    history:input.schemaVersion===1?[]:validateHistory(input.history),
    settings:{filter:['all','remaining','completed'].includes(source.filter)?source.filter:'all',
      withSpots:source.withSpots===true,compact:source.compact!==false,
      selectedLocationId:locations.some(l=>l.id===source.selectedLocationId)?source.selectedLocationId:(locations[0]?.id??null)}};


  return result;
}

function validateOreTypes(input){
 if(!Array.isArray(input)||input.some(ore=>!ORE_MAP.has(ore))||new Set(input).size!==input.length)fail('Invalid or duplicate ore type.');
 return [...input];
}
export function validateState(input){
 if(!input||![1,2,3,4,5].includes(input.schemaVersion))fail('Unsupported backup format.');
 if(input.schemaVersion<4)return validateState(migrateLegacy(validateLegacyState(input)));
 if(!Array.isArray(input.locations)||!Array.isArray(input.spots)||!Array.isArray(input.rotations))fail('Invalid catalog or rotations.');
 input=normalizeCatalog(input);
 const ids=new Set(),cityNames=new Set(),rotationNames=new Set();
 const id=value=>{identifier(value);if(ids.has(value))fail('Duplicate record ID.');ids.add(value);return value;};
 const locations=input.locations.map(city=>{
  if(!city||typeof city.open!=='boolean')fail('Invalid city.');
  const name=validName(city.name,'city');if(cityNames.has(name.toLowerCase()))fail('Duplicate city name.');cityNames.add(name.toLowerCase());
  return {id:id(city.id),name,open:city.open,systemKey:city.systemKey,category:city.category,archived:city.archived};
 });
 const cityIds=new Set(locations.map(c=>c.id));
 const spots=input.spots.map(spot=>{
  if(!spot||!cityIds.has(spot.locationId))fail('Unknown spot city.');
  return {id:id(spot.id),locationId:spot.locationId,name:validName(spot.name,'spot'),ores:validateOreTypes(spot.ores)};
 });
 const definitions=new Map(spots.map(s=>[s.id,s]));
 const rotations=input.rotations.map(rotation=>{
  if(!rotation||!Array.isArray(rotation.entries))fail('Invalid rotation.');
  const name=validName(rotation.name,'rotation');if(rotationNames.has(name.toLowerCase()))fail('Duplicate rotation name.');rotationNames.add(name.toLowerCase());
  if(!Array.isArray(rotation.locationIds)||new Set(rotation.locationIds).size!==rotation.locationIds.length||rotation.locationIds.some(cityId=>!cityIds.has(cityId)))fail('Invalid rotation cities.');
  const selectedSpots=new Set();
  return {id:id(rotation.id),name,locationIds:[...rotation.locationIds],collection:validateCounts(rotation.collection),entries:rotation.entries.map(entry=>{
   if(!entry||!definitions.has(entry.spotId)||typeof entry.completed!=='boolean')fail('Invalid spot reference.');
   const quantities=validateCounts(entry.quantities),definition=definitions.get(entry.spotId);
   if(selectedSpots.has(entry.spotId)||!rotation.locationIds.includes(definition.locationId))fail('Duplicate spot or missing rotation city.');
   selectedSpots.add(entry.spotId);
   if(ORES.some(ore=>!definition.ores.includes(ore.id)&&quantities[ore.id]!==0))fail('Quantity assigned to an unconfigured ore.');
   return {id:id(entry.id),spotId:entry.spotId,completed:entry.completed,quantities};
  })};
 });
 const activeRotationId=input.activeRotationId;
 if(activeRotationId!==null&&!rotations.some(r=>r.id===activeRotationId))fail('Unknown active rotation.');
 const source=input.settings||{};
 const result={schemaVersion:5,locations,spots,rotations,activeRotationId,history:validateHistory(input.history),
  settings:{view:source.view==='rotation'&&activeRotationId?'rotation':'general',
   filter:['all','remaining','completed'].includes(source.filter)?source.filter:'all',
   withSpots:source.withSpots===true,compact:source.compact!==false,
   selectedLocationId:cityIds.has(source.selectedLocationId)?source.selectedLocationId:(locations[0]?.id??null),cityMenuCollapsed:source.cityMenuCollapsed===true,cityOrder:cityOrder(locations,source.cityOrder)}};
 for(const rotation of rotations)collectionSummary(result,rotation.id);
 return result;
}
function migrateLegacy(old){
 const next={schemaVersion:4,locations:old.locations.map(({id,name,open})=>({id,name,open})),spots:[],rotations:[],history:clone(old.history),activeRotationId:old.activeRotationId,
  settings:{...old.settings,view:old.activeRotationId?'rotation':'general'}};
 const counts=items=>{const out=emptyCounts();for(const item of items)out[item.ore]=addCount(out[item.ore],item.quantity);return out;};
 const key=spot=>JSON.stringify([spot.locationId,spot.name,[...spot.ores].sort()]);
 const byConfig=new Map(),byId=new Map();
 for(const city of old.locations)for(const spot of city.spots){
  const definition={id:spot.id,name:spot.name,locationId:city.id,ores:spot.ores.map(item=>item.ore)};
  next.spots.push(definition);byId.set(definition.id,definition);if(!byConfig.has(key(definition)))byConfig.set(key(definition),definition);
 }
 function recoverCity(entry){
  let city=next.locations.find(c=>c.id===entry.locationId)||next.locations.find(c=>c.name.toLowerCase()===entry.cityName.toLowerCase());
  if(!city){city={id:uid(),name:entry.cityName,open:true};next.locations.push(city);}return city;
 }
 for(const rotation of old.rotations){
  const recovered={id:rotation.id,name:rotation.name,collection:clone(rotation.collection),entries:[]};
  for(const entry of rotation.entries){
   const city=recoverCity(entry),candidate={name:entry.name,locationId:city.id,ores:entry.ores.map(item=>item.ore)};
   let definition=byId.get(entry.sourceSpotId);
   if(!definition||key(definition)!==key(candidate))definition=byConfig.get(key(candidate));
   if(!definition){definition={id:uid(),...candidate};next.spots.push(definition);byId.set(definition.id,definition);byConfig.set(key(definition),definition);}
   recovered.entries.push({id:entry.id,spotId:definition.id,completed:entry.completed,quantities:counts(entry.ores)});
  }
  next.rotations.push(recovered);
 }
 const baseRows=old.locations.flatMap(city=>city.spots);
 if(Object.values(old.collection).some(Boolean)||baseRows.some(spot=>spot.completed||spot.ores.some(item=>item.quantity>0))){
  let name='Recovered session',n=2;while(next.rotations.some(r=>r.name.toLowerCase()===name.toLowerCase()))name='Recovered session '+n++;
  const recovered={id:uid(),name,collection:clone(old.collection),entries:baseRows.map(spot=>({id:uid(),spotId:spot.id,completed:spot.completed,quantities:counts(spot.ores)}))};
  next.rotations.push(recovered);if(!next.activeRotationId)next.activeRotationId=recovered.id;
 }
 return next;
}
export function activeRotation(state,rotationId=state.activeRotationId){return state.rotations.find(r=>r.id===rotationId)||null;}
export function getSpot(state,id){return state.spots.find(s=>s.id===id)||null;}
export function catalogRows(state){
 return state.spots.map(definition=>({spot:{id:definition.id,spotId:definition.id,name:definition.name,locationId:definition.locationId,ores:definition.ores.map(ore=>({ore,quantity:0})),definition},location:state.locations.find(c=>c.id===definition.locationId)}));
}
export function scopeRows(state,rotationId=state.activeRotationId){
 const rotation=activeRotation(state,rotationId);if(!rotation)return [];
 return rotation.entries.map(entry=>{
  const definition=getSpot(state,entry.spotId),location=state.locations.find(c=>c.id===definition.locationId);
  return {spot:{id:entry.id,spotId:definition.id,name:definition.name,locationId:location.id,cityName:location.name,completed:entry.completed,
   ores:definition.ores.map(ore=>({ore,quantity:entry.quantities[ore]})),entry,definition},location};
 });
}
export function scopeLocations(state){
 const groups=new Map();for(const {spot,location} of scopeRows(state)){if(!groups.has(location.id))groups.set(location.id,{...location,spots:[]});groups.get(location.id).spots.push(spot);}return [...groups.values()];
}
export function summary(locations){
 const out={total:0,completed:0,remaining:0,ores:0,percent:0,byOre:emptyCounts()};
 for(const city of locations)for(const spot of city.spots){out.total++;if(spot.completed)out.completed++;for(const item of spot.ores){out.ores=addCount(out.ores,item.quantity);out.byOre[item.ore]=addCount(out.byOre[item.ore],item.quantity);}}
 out.remaining=out.total-out.completed;out.percent=out.total?Math.round(out.completed/out.total*100):0;return out;
}
export function collectionSummary(state,rotationId=state.activeRotationId){
 const rotation=activeRotation(state,rotationId);if(!rotation)return {byOre:emptyCounts(),total:0};
 const byOre={...rotation.collection};let total=Object.values(byOre).reduce(addCount,0);
 for(const entry of rotation.entries)for(const ore of ORES){byOre[ore.id]=addCount(byOre[ore.id],entry.quantities[ore.id]);total=addCount(total,entry.quantities[ore.id]);}
 return {byOre,total};
}
function requireRotation(state){const rotation=activeRotation(state);if(!rotation)fail('Select a rotation first.');return rotation;}
export function adjustCollection(state,oreId,delta){
 if(!ORE_MAP.has(oreId)||![1,-1].includes(delta))fail('Invalid collection change.');
 const rotation=requireRotation(state),totals=collectionSummary(state);
 if(delta===1){addCount(totals.total,1);rotation.collection[oreId]=addCount(rotation.collection[oreId],1);}
 else if(totals.byOre[oreId]>0){if(rotation.collection[oreId]>0)rotation.collection[oreId]--;else{const entry=[...rotation.entries].reverse().find(e=>e.quantities[oreId]>0);if(entry)entry.quantities[oreId]--;}}
 return state;
}
export function setEntryQuantity(state,entryId,oreId,quantity){
 const rotation=requireRotation(state),entry=rotation.entries.find(e=>e.id===entryId),definition=entry&&getSpot(state,entry.spotId);
 if(!entry||!definition.ores.includes(oreId)||!Number.isSafeInteger(quantity)||quantity<0)fail('Invalid quantity.');
 addCount(collectionSummary(state).total-entry.quantities[oreId],quantity);entry.quantities[oreId]=quantity;
}
export function resetProgress(state){
 requireRotation(state);const next=clone(state),rotation=activeRotation(next);rotation.collection=emptyCounts();for(const entry of rotation.entries){entry.completed=false;entry.quantities=emptyCounts();}return next;
}
export function addGeneralSpot(state,locationId,name='New spot'){
 if(state.settings.view!=='general')fail('New spots can only be created in General.');
 if(!state.locations.some(c=>c.id===locationId&&!c.archived))fail('Unknown or unlisted city.');
 const spot={id:uid(),locationId,name:validName(name,'spot'),ores:['copper']};state.spots.push(spot);return spot;
}
export function moveGeneralSpot(state,spotId,locationId){
 const spot=getSpot(state,spotId);if(!spot||!state.locations.some(c=>c.id===locationId&&!c.archived))fail('Unknown spot or city.');spot.locationId=locationId;
 for(const rotation of state.rotations)if(rotation.entries.some(entry=>entry.spotId===spotId)&&!rotation.locationIds.includes(locationId))rotation.locationIds.push(locationId);
}
export function setGeneralOres(state,spotId,types){
 const spot=getSpot(state,spotId),ores=validateOreTypes(types);if(!spot)fail('Unknown spot.');
 const removed=spot.ores.filter(ore=>!ores.includes(ore));
 for(const rotation of state.rotations)for(const entry of rotation.entries.filter(e=>e.spotId===spotId))for(const ore of removed){
  rotation.collection[ore]=addCount(rotation.collection[ore],entry.quantities[ore]);entry.quantities[ore]=0;
 }
 spot.ores=ores;
}
export function spotUsage(state,spotId){return state.rotations.filter(r=>r.entries.some(e=>e.spotId===spotId)).length;}
export function deleteGeneralSpot(state,spotId,confirmed=false){
 if(spotUsage(state,spotId)&&!confirmed)fail('Confirm deletion of a spot used by a rotation.');
 for(const rotation of state.rotations){
  for(const entry of rotation.entries.filter(e=>e.spotId===spotId))for(const ore of ORES)rotation.collection[ore.id]=addCount(rotation.collection[ore.id],entry.quantities[ore.id]);
  rotation.entries=rotation.entries.filter(e=>e.spotId!==spotId);
 }
 state.spots=state.spots.filter(s=>s.id!==spotId);
}
export function deleteGeneralCity(state,locationId,confirmed=false){
 const city=state.locations.find(c=>c.id===locationId);if(!city)fail('Unknown city.');if(isFixedCity(city))fail('Standard cities cannot be deleted.');
 const spots=state.spots.filter(s=>s.locationId===locationId);
 if(spots.some(s=>spotUsage(state,s.id))&&!confirmed)fail('Confirm deletion of spots used by rotations.');
 for(const spot of spots)deleteGeneralSpot(state,spot.id,true);
 for(const rotation of state.rotations)rotation.locationIds=rotation.locationIds.filter(id=>id!==locationId);
 state.locations=state.locations.filter(c=>c.id!==locationId);
 state.settings.cityOrder=cityOrder(state.locations,state.settings.cityOrder);
 if(state.settings.selectedLocationId===locationId)state.settings.selectedLocationId=state.locations[0]?.id??null;
}
export function createRotation(state){
 let n=1;while(state.rotations.some(r=>r.name.toLowerCase()==='rotation '+n))n++;
 const rotation={id:uid(),name:'Rotation '+n,entries:[],locationIds:[],collection:emptyCounts()};state.rotations.push(rotation);state.activeRotationId=rotation.id;state.settings.view='rotation';return rotation;
}
export function duplicateRotation(state,rotationId){
 const source=activeRotation(state,rotationId);if(!source)fail('Unknown rotation.');
 const base=source.name+' copy';let name=base,n=2;while(state.rotations.some(r=>r.name.toLowerCase()===name.toLowerCase()))name=base+' '+n++;
 const copy={id:uid(),name,locationIds:[...source.locationIds],collection:emptyCounts(),entries:source.entries.map(e=>({id:uid(),spotId:e.spotId,completed:false,quantities:emptyCounts()}))};
 state.rotations.push(copy);state.activeRotationId=copy.id;state.settings.view='rotation';return copy;
}
export function addRotationSpot(state,locationId,spotId){
 const rotation=requireRotation(state),spot=getSpot(state,spotId);if(!spot||spot.locationId!==locationId)fail('Unknown General spot.');
 addRotationCity(state,locationId);
 const existing=rotation.entries.find(e=>e.spotId===spotId);if(existing)return existing;
 const entry={id:uid(),spotId,completed:false,quantities:emptyCounts()};rotation.entries.push(entry);return entry;
}
export function addRotationCity(state,locationId){
 const rotation=requireRotation(state),city=state.locations.find(c=>c.id===locationId&&!c.archived);if(!city)fail('Select a city from General.');
 if(!rotation.locationIds.includes(locationId))rotation.locationIds.push(locationId);return city;
}
export function removeRotationCity(state,locationId){
 const rotation=requireRotation(state),entries=rotation.entries.filter(entry=>getSpot(state,entry.spotId)?.locationId===locationId);
 for(const entry of entries)removeRotationSpot(state,entry.id);
 rotation.locationIds=rotation.locationIds.filter(id=>id!==locationId);
}
export function removeRotationSpot(state,entryId){
 const rotation=requireRotation(state),entry=rotation.entries.find(e=>e.id===entryId);if(!entry)return;
 for(const ore of ORES)rotation.collection[ore.id]=addCount(rotation.collection[ore.id],entry.quantities[ore.id]);
 rotation.entries=rotation.entries.filter(e=>e.id!==entryId);
}
export function moveRotationSpot(state,entryId,targetId,after=false){
 const rotation=requireRotation(state),from=rotation.entries.findIndex(e=>e.id===entryId),target=targetId===null?null:rotation.entries.find(e=>e.id===targetId);
 if(from<0||(targetId!==null&&!target)||entryId===targetId)return;
 const [entry]=rotation.entries.splice(from,1),index=target?rotation.entries.indexOf(target)+(after?1:0):rotation.entries.length;rotation.entries.splice(index,0,entry);
}
export function saveSession(state,savedAt=new Date().toISOString()){
 const rotation=requireRotation(state),entry={id:uid(),savedAt,rotationName:rotation.name,quantities:clone(collectionSummary(state).byOre)};
 validateHistory([entry]);state.history.push(entry);return entry;
}

export function serializeHistory(state){
  return JSON.stringify({app:APP_ID,kind:'history',schemaVersion:1,exportedAt:new Date().toISOString(),history:validateHistory(state.history)},null,2);
}
export function serializeBackup(state){
  return JSON.stringify({app:APP_ID,exportedAt:new Date().toISOString(),data:validateState(state)},null,2);
}
export function parseImport(text){
  let input;try{input=JSON.parse(text);}catch{fail('This file is not valid JSON.');}
  if(input?.app!==APP_ID)fail('Choose a Medivia Mining Tracker backup.');
  if(input.kind==='history'){
    if(input.schemaVersion!==1)fail('Unsupported history backup.');
    return {kind:'history',history:validateHistory(input.history)};
  }
  if(!input.data)fail('Invalid backup.');return {kind:'full',data:validateState(input.data)};
}
export function parseBackup(text){
  const result=parseImport(text);if(result.kind!=='full')fail('Choose a full backup.');return result.data;
}
export function mergeHistory(state,entries){
  const incoming=validateHistory(entries),existing=new Map(state.history.map(e=>[e.id,e])),additions=[];
  for(const entry of incoming){
    if(!existing.has(entry.id))additions.push(entry);
    else if(JSON.stringify(existing.get(entry.id))!==JSON.stringify(entry))fail('Conflicting session ID. No history was imported.');
  }
  state.history.push(...additions);return additions.length;
}
