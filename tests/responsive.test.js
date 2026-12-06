import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,clone,orderedCities,moveCity,validateState,serializeBackup,parseBackup,STORAGE_KEY,addGeneralSpot,createRotation,addRotationSpot,adjustCollection,saveSession,deleteGeneralCity} from '../model.js';
import {launch} from './dom-fixture.js';

function seeded(){const state=createState();addGeneralSpot(state,'location-0','Shared mine');return state;}
const uiFor=state=>launch(new Map([[STORAGE_KEY,JSON.stringify(state)]]));
const menuOrder=ui=>ui.all('[data-city-tile]').map(tile=>tile.dataset.cityTile);

test('city ordering survives backup and migration without changing catalog, categories, progress or history',()=>{
 const state=seeded(),spot=state.spots[0];createRotation(state);addRotationSpot(state,spot.locationId,spot.id);for(let i=0;i<7;i++)adjustCollection(state,'gold',1);saveSession(state);
 const data=clone({spots:state.spots,rotations:state.rotations,history:state.history,locations:state.locations});
 moveCity(state,'location-25','location-0');moveCity(state,'location-1',null);
 assert.equal(orderedCities(state)[0].name,'Sheol');assert.equal(orderedCities(state).at(-1).name,'Arak');
 assert.deepEqual({spots:state.spots,rotations:state.rotations,history:state.history,locations:state.locations},data);
 assert.deepEqual(parseBackup(serializeBackup(state)).settings.cityOrder,state.settings.cityOrder);
 const legacy=clone(state);delete legacy.settings.cityOrder;const upgraded=validateState(legacy);
 assert.equal(orderedCities(upgraded)[0].name,'Abukir');assert.deepEqual(upgraded.spots,state.spots);assert.deepEqual(upgraded.rotations,state.rotations);
 const malformed=clone(state);malformed.settings.cityOrder=['missing','location-1','location-1'];
 const recovered=validateState(malformed);assert.equal(orderedCities(recovered)[0].name,'Arak');assert.equal(new Set(recovered.settings.cityOrder).size,state.locations.length);
});

test('custom city deletion and invalid moves never corrupt the saved city order',()=>{
 const state=seeded();state.locations.push({id:'custom',name:'Custom',open:true,systemKey:null,category:null,archived:false});
 moveCity(state,'custom','location-0');assert.equal(orderedCities(state)[0].id,'custom');deleteGeneralCity(state,'custom');
 assert.ok(!state.settings.cityOrder.includes('custom'));assert.deepEqual(validateState(state),state);
 const before=clone(state);assert.throws(()=>moveCity(state,'location-0','missing'));assert.deepEqual(state,before);
});

test('HTML city dragging saves the visual order and keeps selection and category colors attached to each city',async()=>{
 const ui=uiFor(seeded()),handle=ui.$('[data-drag-city="location-25"]'),target=ui.$('[data-city-tile="location-0"]');
 await handle.emit('dragstart',{dataTransfer:{setData(){}}});assert.ok(handle.closest('[data-city-tile]').classList.contains('city-dragging'));
 await target.emit('dragover',{clientY:101});assert.ok(target.classList.contains('drop-before'));
 await target.emit('drop',{clientY:101});assert.equal(menuOrder(ui)[0],'location-25');assert.equal(ui.state().settings.selectedLocationId,'location-0');
 assert.equal(ui.$('[data-city-tile="location-25"]').dataset.cityCategory,'special');assert.equal(ui.$('[data-city-tile="location-0"]').dataset.cityCategory,'premium');
 const reload=launch(ui.saved);assert.equal(menuOrder(reload)[0],'location-25');
 await reload.$('[data-drag-city="location-25"]').emit('keydown',{altKey:true,key:'ArrowDown'});assert.equal(menuOrder(reload)[1],'location-25');
});

test('touch city reordering works, while a cancelled gesture leaves the order unchanged',async()=>{
 const ui=uiFor(seeded()),handle=ui.$('[data-drag-city="location-25"]');
 ui.document.elementFromPoint=()=>ui.$('[data-city-tile="location-0"]');
 await handle.emit('pointerdown',{pointerType:'touch',pointerId:3,clientY:180});
 await handle.emit('pointermove',{pointerType:'touch',pointerId:3,clientY:101,clientX:20});
 await handle.emit('pointerup',{pointerType:'touch',pointerId:3,clientY:101});assert.equal(menuOrder(ui)[0],'location-25');
 const before=clone(ui.state());const next=ui.$('[data-drag-city="location-1"]');
 await next.emit('pointerdown',{pointerType:'touch',pointerId:4,clientY:180});await next.emit('pointermove',{pointerType:'touch',pointerId:4,clientY:101,clientX:20});await next.emit('pointercancel',{pointerId:4});
 assert.deepEqual(ui.state(),before);
});

test('mouse dragging reorders cities with pointer capture and ignores secondary buttons',async()=>{
 const ui=uiFor(seeded()),handle=ui.$('[data-drag-city="location-1"]');
 ui.document.elementFromPoint=()=>ui.$('[data-city-tile="location-0"]');
 await handle.emit('pointerdown',{pointerType:'mouse',button:0,pointerId:1,clientY:180});
 await handle.emit('pointermove',{pointerType:'mouse',pointerId:1,clientY:101,clientX:20});
 await handle.emit('pointerup',{pointerType:'mouse',pointerId:1,clientY:101});assert.equal(menuOrder(ui)[0],'location-1');
 const before=clone(ui.state());const other=ui.$('[data-drag-city="location-25"]');
 await other.emit('pointerdown',{pointerType:'mouse',button:2,pointerId:2,clientY:180});
 await other.emit('pointermove',{pointerType:'mouse',pointerId:2,clientY:101,clientX:20});
 await other.emit('pointerup',{pointerType:'mouse',pointerId:2,clientY:101});assert.deepEqual(ui.state(),before);
});

test('custom city and ore dropdowns commit edits and remain mounted throughout fade-out',async()=>{
 const ui=uiFor(seeded());const trigger=ui.$('.spot-identity [data-select-trigger]');await trigger.click();
 assert.ok(ui.$('#select-menu').classList.contains('is-open'));assert.equal(ui.$('#select-menu').getAttribute('aria-hidden'),'false');
 assert.equal(ui.$('[data-select-value="location-1"]').dataset.cityCategory,'free');
 await ui.$('[data-select-value="location-1"]').click();assert.equal(ui.state().spots[0].locationId,'location-1');assert.equal(ui.$('#select-menu').hidden,false);assert.equal(ui.$('#select-menu').getAttribute('aria-hidden'),'true');
 assert.equal(ui.$('#select-menu').classList.contains('is-open'),false);await ui.$('[data-select-city="location-1"]').click();
 assert.equal(ui.$('.spot-identity [data-select-trigger] span').textContent,'Arak');
 await ui.$('.add-ore').click();assert.ok(ui.$('#ore-menu').classList.contains('is-open'));assert.equal(ui.$('#ore-menu').dataset.cityCategory,'free');
 await ui.$('#ore-menu').emit('keydown',{key:'Escape'});assert.equal(ui.$('#ore-menu').hidden,false);assert.equal(ui.$('#ore-menu').getAttribute('aria-hidden'),'true');assert.equal(ui.$('#ore-menu').classList.contains('is-open'),false);
});

test('animated rotation dropdowns add only General cities and their existing spots',async()=>{
 const ui=uiFor(seeded());await ui.$('#add-rotation').click();
 await ui.$('#rotation-city-controls [data-select-trigger]').click();await ui.$('[data-select-value="location-0"]').click();
 assert.deepEqual(ui.state().rotations[0].locationIds,['location-0']);
 await ui.$('.city-route-tools [data-select-trigger]').click();const options=ui.all('[data-select-value]');assert.equal(options.length,1);assert.equal(options[0].textContent,'Shared mine');await options[0].click();
 assert.equal(ui.state().rotations[0].entries[0].spotId,ui.state().spots[0].id);assert.equal(ui.$('#total').textContent,'1');assert.equal(ui.$('.city-route-tools [data-select-trigger]').disabled,true);
 await ui.$('#toggle-city-menu').click();assert.equal(ui.$('#toggle-city-menu').getAttribute('aria-label'),'Expand city menu');assert.equal(ui.$('#toggle-city-menu').getAttribute('aria-hidden'),null);
});

test('the complete city row supports dragging without triggering selection or collapse',async()=>{
 for(const selector of ['.city-choice','.city-choice span','.city-count','.city-toggle','[data-city-tile="location-1"]']){
  const ui=uiFor(seeded()),tile=ui.$('[data-city-tile="location-1"]'),source=selector.startsWith('[data-city-tile')?tile:tile.querySelector(selector);
  ui.document.elementFromPoint=()=>ui.$('[data-city-tile="location-0"]');
  await source.emit('pointerdown',{pointerType:'mouse',button:0,pointerId:8,clientY:180});
  await source.emit('pointermove',{pointerType:'mouse',pointerId:8,clientY:101,clientX:150});
  await source.emit('pointerup',{pointerType:'mouse',pointerId:8,clientY:101});
  assert.equal(menuOrder(ui)[0],'location-1');assert.equal(ui.state().settings.selectedLocationId,'location-0');assert.equal(ui.state().locations.find(c=>c.id==='location-1').open,true);
  await ui.$('[data-select-city="location-1"]').emit('click',{detail:1});assert.equal(ui.state().settings.selectedLocationId,'location-0');
  await ui.$('[data-select-city="location-1"]').emit('click',{detail:0});assert.equal(ui.state().settings.selectedLocationId,'location-1');
 }
});

test('ordinary city clicks and toggle clicks still work without a drag',async()=>{
 const ui=uiFor(seeded()),choice=ui.$('[data-select-city="location-1"]');
 await choice.emit('pointerdown',{pointerType:'touch',button:0,pointerId:10,clientY:100});
 await choice.emit('pointerup',{pointerType:'touch',pointerId:10,clientY:101});await choice.emit('click',{detail:1});
 assert.equal(ui.state().settings.selectedLocationId,'location-1');
 const toggle=ui.$('[data-city-tile="location-1"] [data-toggle-city]');
 await toggle.emit('pointerdown',{pointerType:'mouse',button:0,pointerId:11,clientY:100});await toggle.emit('pointerup',{pointerType:'mouse',pointerId:11,clientY:101});await toggle.emit('click',{detail:1});
 assert.equal(ui.state().locations.find(city=>city.id==='location-1').open,false);
});

test('the overview is hidden and the divider toggle remains outside the collapsed navigation',async()=>{
 const ui=uiFor(seeded());assert.equal(ui.$('.overview').hidden,true);
 assert.equal(ui.$('#toggle-city-menu').parentElement,ui.$('.mining-workspace'));
 assert.equal(ui.$('#toggle-city-menu').closest('#city-navigation'),null);assert.equal(ui.$('#toggle-city-menu').closest('.filter-bar'),null);
 await ui.$('#toggle-city-menu').click();assert.equal(ui.$('#city-navigation').getAttribute('inert'),'');assert.equal(ui.$('#toggle-city-menu').getAttribute('aria-expanded'),'false');
 await ui.$('#toggle-city-menu').click();assert.equal(ui.$('#city-navigation').getAttribute('inert'),null);
});

test('Elunor migration and Falcon recategorization preserve identities, spots, order, rotations and sessions',()=>{
 const old=seeded(),elunor=old.locations.find(city=>city.systemKey==='eleonore'),falcon=old.locations.find(city=>city.systemKey==='falcon');
 elunor.name='Eleonore';falcon.category='premium';const mine=addGeneralSpot(old,elunor.id,'Elunor mine');createRotation(old);addRotationSpot(old,elunor.id,mine.id);adjustCollection(old,'copper',1);saveSession(old);
 const migrated=validateState(old);
 assert.equal(migrated.locations.find(city=>city.id===elunor.id).name,'Elunor');assert.equal(migrated.locations.find(city=>city.id===falcon.id).category,'special');
 assert.equal(migrated.locations.length,old.locations.length);assert.deepEqual(migrated.spots,old.spots);assert.deepEqual(migrated.rotations,old.rotations);assert.deepEqual(migrated.history,old.history);assert.deepEqual(migrated.settings.cityOrder,old.settings.cityOrder);
 const ui=uiFor(old);assert.equal(ui.state().locations.find(city=>city.id===elunor.id).name,'Elunor');assert.equal(ui.state().locations.find(city=>city.id===falcon.id).category,'special');
});
