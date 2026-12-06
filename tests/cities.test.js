import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {STORAGE_KEY,createState,visibleCities,isFixedCity,cityCategoryLabel,addGeneralSpot,moveGeneralSpot,deleteGeneralCity,createRotation,addRotationCity,removeRotationCity,addRotationSpot,setEntryQuantity,collectionSummary,scopeRows,validateState,serializeBackup,parseBackup,clone} from '../model.js';
import {launch} from './dom-fixture.js';
function fixture(){
 const s=createState();addGeneralSpot(s,'location-0','Abukir mine');addGeneralSpot(s,'location-0','Second Abukir mine');addGeneralSpot(s,'location-1','Arak mine');return s;
}
const loaded=()=>launch(new Map([[STORAGE_KEY,JSON.stringify(fixture())]]));
const current=ui=>ui.state().rotations.find(r=>r.id===ui.state().activeRotationId);
function oldData(){
 const old=fixture();old.schemaVersion=4;delete old.settings.cityMenuCollapsed;
 old.locations=old.locations.map(({id,name,open})=>({id,name,open}));
 old.locations.push({id:'location-20',name:"Nordag's Isle",open:false},{id:'location-21',name:'Novus',open:true});
 old.spots.push({id:'saved-novus-spot',locationId:'location-21',name:'Saved old mine',ores:['copper']});
 const rotation=createRotation(old),entry=addRotationSpot(old,'location-21','saved-novus-spot');setEntryQuantity(old,entry.id,'copper',8);delete rotation.locationIds;
 old.settings.view='general';old.settings.selectedLocationId='location-0';return old;
}
test('all standard cities are permanently protected, including after renaming',()=>{
 const s=createState();assert.equal(visibleCities(s).length,31);
 for(const city of s.locations){assert.equal(isFixedCity(city),true);assert.throws(()=>deleteGeneralCity(s,city.id,true));}
 const city=s.locations[0];city.name='Renamed standard';city.systemKey=null;assert.throws(()=>deleteGeneralCity(s,city.id,true));
 const restored=validateState(s);assert.ok(restored.locations[0].systemKey);
});
test('custom cities can be deleted with references removed and their collected totals retained',()=>{
 const s=createState();s.locations.push({id:'custom-city',name:'My location',open:true,systemKey:null,category:null,archived:false});
 const spot=addGeneralSpot(s,'custom-city');createRotation(s);const entry=addRotationSpot(s,'custom-city',spot.id);setEntryQuantity(s,entry.id,'copper',5);
 assert.equal(isFixedCity(s.locations.at(-1)),false);assert.throws(()=>deleteGeneralCity(s,'custom-city'));deleteGeneralCity(s,'custom-city',true);
 assert.equal(s.locations.some(c=>c.id==='custom-city'),false);assert.equal(s.spots.length,0);assert.deepEqual(s.rotations[0].locationIds,[]);assert.equal(collectionSummary(s).total,5);
});
test('categories use distinct Free/Premium/Special metadata and exclude the retired menu entries',()=>{
 const s=createState(),byName=name=>s.locations.find(c=>c.name===name);
 assert.equal(byName('Eschen').category,'free');assert.equal(byName('Arak').category,'free');assert.equal(byName('Abukir').category,'premium');assert.equal(byName('Forgula').category,'premium');
 for(const name of ['Sanctum','Elunor','Falcon','Sheol']){assert.equal(byName(name).category,'special');assert.equal(isFixedCity(byName(name)),true);}
 assert.equal(cityCategoryLabel(byName('Eschen')),'Free Account Cities');assert.ok(!visibleCities(s).some(c=>/novus|nordag/i.test(c.name)));
});
test('old records in removed locations retain their spots, references and progress without remaining in the menu',()=>{
 const s=validateState(oldData());assert.equal(s.schemaVersion,5);assert.equal(visibleCities(s).length,31);
 assert.equal(s.spots.find(spot=>spot.id==='saved-novus-spot').locationId,'location-21');assert.equal(s.locations.find(c=>c.id==='location-21').archived,true);
 assert.equal(collectionSummary(s).total,8);assert.equal(scopeRows(s)[0].location.name,'Novus');assert.throws(()=>addRotationCity(s,'location-21'));
});
test('cities and spots are unique references in each rotation and can be reused in others',()=>{
 const s=fixture(),a=createRotation(s),spot=s.spots[0];addRotationCity(s,'location-0');addRotationCity(s,'location-0');
 assert.deepEqual(a.locationIds,['location-0']);assert.equal(a.entries.length,0);const entry=addRotationSpot(s,'location-0',spot.id);addRotationSpot(s,'location-0',spot.id);assert.equal(a.entries.length,1);setEntryQuantity(s,entry.id,'copper',6);
 const b=createRotation(s);addRotationCity(s,'location-0');addRotationSpot(s,'location-0',spot.id);assert.equal(collectionSummary(s).total,0);assert.equal(s.spots.length,3);
 s.activeRotationId=a.id;removeRotationCity(s,'location-0');assert.deepEqual(a.locationIds,[]);assert.equal(a.entries.length,0);assert.equal(collectionSummary(s).total,6);assert.equal(b.entries.length,1);assert.equal(s.spots.length,3);
 assert.throws(()=>addRotationCity(s,'not-in-general'));assert.throws(()=>addRotationSpot(s,'location-1',spot.id));assert.throws(()=>addRotationSpot(s,'location-0','not-in-general'));
});
test('moving a General spot updates every relevant rotation city without duplicating membership',()=>{
 const s=fixture(),spot=s.spots[0],a=createRotation(s);addRotationSpot(s,'location-0',spot.id);const b=createRotation(s);addRotationSpot(s,'location-0',spot.id);
 moveGeneralSpot(s,spot.id,'location-1');moveGeneralSpot(s,spot.id,'location-1');
 for(const rotation of [a,b]){assert.deepEqual(rotation.locationIds,['location-0','location-1']);assert.equal(scopeRows(s,rotation.id)[0].location.id,'location-1');}
});
test('backups retain empty cities, sidebar settings and independent rotation progress',()=>{
 const s=fixture(),a=createRotation(s);addRotationCity(s,'location-2');addRotationSpot(s,'location-0',s.spots[0].id);s.settings.cityMenuCollapsed=true;
 const copy=parseBackup(serializeBackup(s));assert.deepEqual(copy,s);assert.ok(copy.rotations[0].locationIds.includes('location-2'));
 const bad=clone(s);bad.rotations[0].locationIds.push('location-0');assert.throws(()=>validateState(bad));
 const duplicate=clone(s);duplicate.rotations[0].entries.push({...clone(a.entries[0]),id:'duplicate-entry'});assert.throws(()=>validateState(duplicate));
});
test('legacy duplicate spot visits merge safely when upgrading rather than losing collected units',()=>{
 const s=fixture(),a=createRotation(s),entry=addRotationSpot(s,'location-0',s.spots[0].id);setEntryQuantity(s,entry.id,'copper',2);
 const legacy=clone(s);legacy.schemaVersion=4;const second=clone(entry);second.id='second-visit';second.quantities.copper=3;legacy.rotations[0].entries.push(second);delete legacy.rotations[0].locationIds;
 const result=validateState(legacy);assert.equal(result.rotations[0].entries.length,1);assert.equal(collectionSummary(result).total,5);
});
test('fixed-city deletion is absent and guarded in the UI while custom city deletion remains available',async()=>{
 const ui=loaded();assert.equal(ui.$('#delete-scope').hidden,true);await ui.$('#delete-scope').click();assert.equal(ui.state().locations.length,31);
 await ui.$('#add-location').click();ui.$('#new-location').value='My city';await ui.$('#location-form').emit('submit');assert.equal(ui.$('#delete-scope').hidden,false);
 await ui.$('#delete-scope').click();assert.equal(ui.state().locations.length,31);assert.equal(ui.$('#delete-scope').hidden,true);
 await ui.$('#add-rotation').click();assert.equal(ui.$('#delete-scope').hidden,false);
});
test('the entire city menu collapses without replacing its contents and reload restores that preference',async()=>{
 const ui=loaded(),first=ui.$('[data-select-city]');await ui.$('#toggle-city-menu').click();
 assert.equal(ui.state().settings.cityMenuCollapsed,true);assert.equal(ui.$('#city-navigation').getAttribute('inert'),'');assert.ok(ui.$('.mining-workspace').classList.contains('city-menu-collapsed'));assert.equal(ui.$('[data-select-city]'),first);
 const reload=launch(ui.saved);assert.equal(reload.$('#toggle-city-menu').getAttribute('aria-expanded'),'false');await reload.$('#toggle-city-menu').click();assert.equal(reload.$('#city-navigation').getAttribute('inert'),null);
 const css=fs.readFileSync(new URL('../styles.css',import.meta.url),'utf8');assert.match(css,/city-menu-collapsed\{grid-template-columns:0 minmax\(0,1fr\);gap:0/);assert.match(css,/transition:grid-template-columns \.2s ease,gap \.2s ease/);
});
test('rotation city and spot controls work from the main panel even with the city menu closed',async()=>{
 const ui=loaded();await ui.$('#toggle-city-menu').click();await ui.$('#add-rotation').click();
 const select=ui.$('#rotation-city-select');assert.ok(!select.querySelectorAll('option').some(o=>/Novus|Nordag/.test(o.textContent)));select.value='location-0';await select.emit('change');
 assert.deepEqual(current(ui).locationIds,['location-0']);assert.equal(current(ui).entries.length,0);assert.equal(ui.$('#total').textContent,'0');assert.equal(ui.state().settings.cityMenuCollapsed,true);
 let spots=ui.$('[data-select-general-spot="location-0"]');assert.deepEqual(spots.querySelectorAll('option').map(o=>o.textContent),['Add spot...','Abukir mine','Second Abukir mine']);
 spots.value=ui.state().spots[0].id;await spots.emit('change');assert.equal(current(ui).entries.length,1);assert.equal(ui.$('#total').textContent,'1');assert.equal(ui.state().spots.length,3);
 const qty=ui.$('.qty');qty.value='4';await qty.emit('input');await ui.$('[data-remove-rotation-city="location-0"]').click();assert.equal(current(ui).entries.length,0);assert.deepEqual(current(ui).locationIds,[]);assert.equal(ui.state().spots.length,3);assert.equal(ui.$('#ores').textContent,'4');
 await ui.$('#undo').click();assert.equal(current(ui).entries.length,1);assert.deepEqual(current(ui).locationIds,['location-0']);
});
test('choosing a city limits available spots to General records from that city',async()=>{
 const ui=loaded();await ui.$('#add-rotation').click();await ui.$('[data-select-city="location-1"]').click();
 assert.deepEqual(ui.all('[data-add-to-rotation]').map(b=>b.querySelector('span').textContent),['Arak mine']);await ui.$('#add-selected-city').click();assert.deepEqual(current(ui).locationIds,['location-1']);assert.ok(ui.$('#add-selected-city').disabled);
 const picker=ui.$('[data-select-general-spot="location-1"]');assert.deepEqual(picker.querySelectorAll('option').map(o=>o.textContent),['Add spot...','Arak mine']);picker.value=ui.state().spots[2].id;await picker.emit('change');assert.equal(current(ui).entries.length,1);assert.ok(ui.$('[data-select-general-spot="location-1"]').disabled);
 assert.equal(ui.$('#add-spot').hidden,true);assert.equal(ui.$('#add-location').hidden,true);await ui.$('#add-spot').click();assert.equal(ui.state().spots.length,3);
});
test('retired location data stays searchable for editing but never returns to the city menu',async()=>{
 const ui=launch(new Map([[STORAGE_KEY,JSON.stringify(oldData())]]));assert.ok(!ui.all('[data-select-city]').some(b=>/Novus|Nordag/.test(b.textContent)));
 ui.$('#search').value='Saved old mine';await ui.$('#search').emit('input');assert.equal(ui.$('#scope-name').value,'Novus');assert.equal(ui.all('[data-record]').length,1);assert.equal(ui.all('[data-select-city]').length,0);assert.equal(ui.$('#add-spot').hidden,true);
});
