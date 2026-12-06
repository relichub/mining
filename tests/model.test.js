import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ORES,createState,addGeneralSpot,moveGeneralSpot,setGeneralOres,deleteGeneralSpot,deleteGeneralCity,spotUsage,getSpot,setEntryQuantity,removeRotationSpot,createRotation,duplicateRotation,addRotationSpot,moveRotationSpot,scopeRows,scopeLocations,summary,collectionSummary,adjustCollection,saveSession,resetProgress,validateState,serializeBackup,parseBackup,serializeHistory,parseImport,mergeHistory,clone} from '../model.js';
const oldFixture=()=>JSON.parse(fs.readFileSync(new URL('fixtures/legacy-v3.json',import.meta.url),'utf8'));
function seeded(){
 const s=createState(),spot=addGeneralSpot(s,s.locations[0].id,'Mine A');setGeneralOres(s,spot.id,['copper','gold']);
 const other=addGeneralSpot(s,s.locations[1].id,'Mine B');return {s,spot,other};
}
test('General is registration only; mining requires a selected rotation',()=>{
 const {s}=seeded();assert.equal(summary(scopeLocations(s)).total,0);assert.equal(collectionSummary(s).total,0);
 assert.throws(()=>adjustCollection(s,'gold',1));assert.throws(()=>saveSession(s));assert.throws(()=>resetProgress(s));assert.equal(s.history.length,0);
 createRotation(s);assert.throws(()=>addGeneralSpot(s,s.locations[0].id));assert.equal(s.spots.length,2);
});
test('rotations reference one catalog record and synchronize all definition changes',()=>{
 const {s,spot}=seeded(),a=createRotation(s),ea=addRotationSpot(s,spot.locationId,spot.id),b=createRotation(s),eb=addRotationSpot(s,spot.locationId,spot.id);
 assert.equal(s.spots.length,2);assert.equal(ea.spotId,eb.spotId);assert.equal('name' in ea,false);assert.equal('ores' in ea,false);
 spot.name='Shared name';moveGeneralSpot(s,spot.id,s.locations[2].id);setGeneralOres(s,spot.id,['silver','gold','bornite']);
 for(const rotation of [a,b]){const row=scopeRows(s,rotation.id)[0];assert.equal(row.spot.name,'Shared name');assert.equal(row.location.id,s.locations[2].id);assert.deepEqual(row.spot.ores.map(o=>o.ore),['silver','gold','bornite']);}
});
test('independent rotation progress and duplicate configuration do not duplicate General spots',()=>{
 const {s,spot}=seeded(),a=createRotation(s),ea=addRotationSpot(s,spot.locationId,spot.id);
 setEntryQuantity(s,ea.id,'gold',7);ea.completed=true;adjustCollection(s,'silver',1);
 const b=duplicateRotation(s,a.id);assert.equal(s.spots.length,2);assert.equal(b.entries[0].spotId,spot.id);assert.equal(b.entries[0].completed,false);assert.equal(collectionSummary(s).total,0);
 setEntryQuantity(s,b.entries[0].id,'copper',3);
 assert.equal(collectionSummary(s,a.id).total,8);assert.equal(collectionSummary(s,b.id).total,3);
 assert.equal(summary(scopeLocations(s)).completed,0);s.activeRotationId=a.id;assert.equal(summary(scopeLocations(s)).completed,1);
 assert.equal(addRotationSpot(s,spot.locationId,spot.id).id,ea.id);assert.equal(a.entries.length,1);
});
test('removing ore types preserves collected totals in every referencing rotation',()=>{
 const {s,spot}=seeded(),a=createRotation(s),ea=addRotationSpot(s,spot.locationId,spot.id);
 setEntryQuantity(s,ea.id,'gold',4);saveSession(s);const b=createRotation(s),eb=addRotationSpot(s,spot.locationId,spot.id);setEntryQuantity(s,eb.id,'gold',9);
 setGeneralOres(s,spot.id,['copper','silver']);
 assert.equal(ea.quantities.gold,0);assert.equal(eb.quantities.gold,0);assert.equal(a.collection.gold,4);assert.equal(b.collection.gold,9);
 assert.equal(collectionSummary(s,a.id).total,4);assert.equal(collectionSummary(s,b.id).total,9);
 assert.equal(s.history[0].quantities.gold,4);assert.deepEqual(scopeRows(s)[0].spot.ores.map(o=>o.ore),['copper','silver']);
});
test('removing membership preserves the catalog and ore totals',()=>{
 const {s,spot}=seeded(),a=createRotation(s),entry=addRotationSpot(s,spot.locationId,spot.id);setEntryQuantity(s,entry.id,'copper',5);
 removeRotationSpot(s,entry.id);assert.equal(a.entries.length,0);assert.ok(getSpot(s,spot.id));assert.equal(collectionSummary(s).total,5);
 addRotationSpot(s,spot.locationId,spot.id);assert.equal(collectionSummary(s).total,5);
});
test('permanent spot/city deletion requires confirmation and preserves totals and sessions',()=>{
 const {s,spot}=seeded(),a=createRotation(s),ea=addRotationSpot(s,spot.locationId,spot.id);setEntryQuantity(s,ea.id,'gold',6);saveSession(s);
 const b=createRotation(s),eb=addRotationSpot(s,spot.locationId,spot.id);setEntryQuantity(s,eb.id,'gold',2);
 const before=clone(s);assert.equal(spotUsage(s,spot.id),2);assert.throws(()=>deleteGeneralSpot(s,spot.id));assert.deepEqual(s,before);
 assert.throws(()=>deleteGeneralCity(s,spot.locationId));assert.deepEqual(s,before);
 deleteGeneralSpot(s,spot.id,true);assert.equal(spotUsage(s,spot.id),0);assert.equal(getSpot(s,spot.id),null);
 assert.equal(collectionSummary(s,a.id).total,6);assert.equal(collectionSummary(s,b.id).total,2);assert.equal(s.history.length,1);
});
test('legacy v3 migration preserves old totals, order, completion and shared references',()=>{
 const old=oldFixture(),s=validateState(old);
 assert.equal(s.schemaVersion,5);assert.equal(s.spots.length,2);
 const [a,b,recovered]=s.rotations;assert.equal(a.entries[0].spotId,b.entries[0].spotId);
 assert.equal(a.entries[0].completed,true);assert.equal(collectionSummary(s,a.id).total,7);assert.equal(collectionSummary(s,b.id).total,10);assert.equal(collectionSummary(s,recovered.id).total,9);
 assert.deepEqual(s.history,old.history);for(const city of old.locations)assert.equal(s.locations.find(c=>c.id===city.id).open,city.open);
});
test('legacy conflicting snapshots and orphan cities are recovered without overwriting General',()=>{
 const old=oldFixture();old.rotations[1].entries[0].name='Different spot';old.rotations[1].entries[0].locationId='deleted-city';old.rotations[1].entries[0].cityName='Recovered city';old.rotations[1].entries[0].sourceSpotId=null;
 const s=validateState(old);assert.equal(s.spots.length,3);assert.equal(s.spots[0].name,'Mine A');
 const row=scopeRows(s,s.rotations[1].id)[0];assert.equal(row.spot.name,'Different spot');assert.equal(row.location.name,'Recovered city');assert.equal(collectionSummary(s,s.rotations[1].id).total,10);
});
test('v1/v2 saves recover base sessions and retain all catalog records',()=>{
 for(const schemaVersion of [1,2]){
  const old={schemaVersion,locations:[{id:'city',name:'City',open:false,spots:[{id:'mine',name:'Mine',ore:'gold',quantity:12,completed:true}]}],settings:{compact:true}};
  if(schemaVersion===2){old.history=[];old.collection=Object.fromEntries(ORES.map(o=>[o.id,o.id==='silver'?3:0]));}
  const s=validateState(old);assert.equal(s.spots.length,1);assert.deepEqual(s.spots[0].ores,['gold']);assert.equal(s.rotations.length,1);
  assert.equal(collectionSummary(s).total,schemaVersion===1?12:15);assert.equal(s.rotations[0].entries[0].completed,true);assert.equal(s.locations[0].open,false);
 }
});
test('backup round-trips references, selections, collapsed cities, ordering and independent progress',()=>{
 const {s,spot,other}=seeded();createRotation(s);const a=addRotationSpot(s,spot.locationId,spot.id),b=addRotationSpot(s,other.locationId,other.id);setEntryQuantity(s,a.id,'gold',8);
 moveRotationSpot(s,a.id,b.id,true);s.locations[0].open=false;saveSession(s);s.settings.view='general';
 assert.deepEqual(parseBackup(serializeBackup(s)),s);
});
test('history import is idempotent and conflicting IDs cannot partially mutate data',()=>{
 const source=createState();createRotation(source);adjustCollection(source,'gold',1);saveSession(source);
 const dest=createState();const history=parseImport(serializeHistory(source));assert.equal(mergeHistory(dest,history.history),1);assert.equal(mergeHistory(dest,history.history),0);
 const before=clone(dest),bad=clone(history.history);bad[0].quantities.gold=7;assert.throws(()=>mergeHistory(dest,bad));assert.deepEqual(dest,before);
});
test('all ores clamp at zero and invalid references, types and overflow are rejected',()=>{
 const {s,spot}=seeded();createRotation(s);const entry=addRotationSpot(s,spot.locationId,spot.id);
 for(const ore of ORES){adjustCollection(s,ore.id,1);adjustCollection(s,ore.id,-1);adjustCollection(s,ore.id,-1);}assert.equal(collectionSummary(s).total,0);
 assert.throws(()=>setEntryQuantity(s,entry.id,'gold',-1));assert.throws(()=>setGeneralOres(s,spot.id,['copper','copper']));
 s.rotations[0].collection.gold=Number.MAX_SAFE_INTEGER;assert.throws(()=>adjustCollection(s,'copper',1));s.rotations[0].collection.gold=0;
 const bad=clone(s);bad.rotations[0].entries[0].spotId='missing';assert.throws(()=>validateState(bad));assert.throws(()=>parseImport('{'));
});
test('reset preserves other rotations and history while clearing only the selected rotation',()=>{
 const {s,spot}=seeded(),a=createRotation(s);addRotationSpot(s,spot.locationId,spot.id);adjustCollection(s,'silver',1);saveSession(s);
 const b=createRotation(s);addRotationSpot(s,spot.locationId,spot.id);adjustCollection(s,'gold',1);
 const reset=resetProgress(s);assert.equal(collectionSummary(reset,b.id).total,0);assert.equal(collectionSummary(reset,a.id).total,1);assert.equal(reset.history.length,1);assert.equal(reset.spots.length,2);
});
test('official Mining levels cover all fourteen ores',()=>{
 assert.deepEqual(ORES.map(ore=>ore.miningLevel),[10,15,20,25,30,35,40,45,50,60,70,85,90,100]);
});
