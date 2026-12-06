import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ORES,STORAGE_KEY,createState,addGeneralSpot,setGeneralOres,serializeBackup,serializeHistory,createRotation,addRotationSpot,adjustCollection,saveSession} from '../model.js';
import {launch} from './dom-fixture.js';
function fixture(){
 const s=createState(),a=addGeneralSpot(s,s.locations[0].id,'Mine A');setGeneralOres(s,a.id,['copper','gold']);
 addGeneralSpot(s,s.locations[0].id,'Mine B');addGeneralSpot(s,s.locations[1].id,'Mine C');return s;
}
const loaded=()=>launch(new Map([[STORAGE_KEY,JSON.stringify(fixture())]]));
const active=ui=>ui.state().rotations.find(r=>r.id===ui.state().activeRotationId);
async function addFirst(ui){const button=ui.all('[data-add-to-rotation]').find(b=>!b.disabled);assert.ok(button);await button.click();}
async function makeRoute(ui){await ui.$('#add-rotation').click();await addFirst(ui);return active(ui).id;}
async function goGeneral(ui){await ui.$('[data-view-general]').click();}
async function restore(ui,text,confirmation=true){
 const input=ui.$('#backup-file');input.files=[{text:async()=>text}];const pending=input.emit('change');
 if(confirmation){for(let i=0;i<10&&!ui.$('#confirm-dialog').open;i++)await new Promise(setImmediate);if(ui.$('#confirm-dialog').open)await ui.$('#confirm-dialog').close('confirm');}await pending;
}
test('fresh General cannot collect, complete, reset or save a mining session',async()=>{
 const ui=loaded();assert.equal(ui.$('[data-view-general]').textContent,'General');assert.equal(ui.$('#total').textContent,'0');assert.equal(ui.$('#ores').textContent,'0');
 assert.equal(ui.all('.completion-check').length,0);assert.equal(ui.all('.qty').length,0);assert.equal(ui.all('[data-select-city]').length,31);
 await ui.$('[data-collect="gold"]').click();await ui.$('#save-session').click();await ui.$('#reset').click();assert.equal(ui.state().rotations.length,0);assert.equal(ui.state().history.length,0);
 assert.ok(ui.$('#save-session').disabled);assert.equal(ui.$('[data-collect="gold"]').getAttribute('aria-disabled'),'true');
});
test('General alone creates reusable spots; routes cannot create catalog records',async()=>{
 const ui=loaded();await ui.$('#add-spot').click();assert.equal(ui.state().spots.length,4);const id=ui.state().spots.at(-1).id;
 ui.$('[data-record="'+id+'"] .spot-name').value='Permanent mine';await ui.$('[data-record="'+id+'"] .spot-name').emit('input');
 await ui.$('#add-rotation').click();assert.equal(ui.$('#add-spot').hidden,true);await ui.$('#add-spot').click();assert.equal(ui.state().spots.length,4);
 await ui.$('[data-add-to-rotation="'+id+'"]').click();assert.equal(active(ui).entries[0].spotId,id);
 await ui.$('#add-rotation').click();await ui.$('[data-add-to-rotation="'+id+'"]').click();assert.equal(ui.state().spots.length,4);assert.equal(ui.state().rotations.length,2);assert.equal(ui.$('.spot-name-label').textContent,'Permanent mine');
});
test('only the selected rotation drives every analytical counter, even while browsing General',async()=>{
 const ui=loaded(),a=await makeRoute(ui),qty=ui.$('[data-field=quantity][data-ore="gold"]');qty.value='6';await qty.emit('input');
 ui.$('.completion-check').checked=true;await ui.$('.completion-check').emit('change');assert.equal(ui.$('#total').textContent,'1');assert.equal(ui.$('#completed').textContent,'1');assert.equal(ui.$('#percent').textContent,'100%');assert.equal(ui.$('.group-count').textContent,'1/1');
 const b=await makeRoute(ui);assert.equal(ui.$('#ores').textContent,'0');assert.equal(ui.$('#completed').textContent,'0');await ui.$('[data-collect="copper"]').click();assert.equal(ui.$('#ores').textContent,'1');
 await goGeneral(ui);assert.equal(ui.state().activeRotationId,b);assert.equal(ui.$('#ores').textContent,'1');assert.equal(ui.$('#progress-label').textContent,'Rotation 2');
 await ui.$('[data-collect="gold"]').click();assert.equal(ui.$('#ores').textContent,'1');assert.ok(ui.$('#save-session').disabled);
 await ui.$('[data-select-rotation="'+a+'"]').click();assert.equal(ui.$('#ores').textContent,'6');assert.equal(ui.$('#completed').textContent,'1');assert.equal(ui.$('#remaining').textContent,'0');assert.equal(ui.$('#progress-label').textContent,'Rotation 1');
});
test('central name/city/ore edits immediately resolve in all rotations without duplicated registrations',async()=>{
 const ui=loaded(),id=ui.state().spots[0].id,a=await makeRoute(ui),b=await makeRoute(ui);await goGeneral(ui);
 ui.$('[data-record="'+id+'"] .spot-name').value='Shared name';await ui.$('[data-record="'+id+'"] .spot-name').emit('input');
 await ui.$('[data-record="'+id+'"] .add-ore').click();await ui.$('[data-pick-ore="bornite"]').click();
 const select=ui.$('[data-record="'+id+'"] [data-field=city]');select.value='location-1';await select.emit('change');
 assert.equal(ui.state().spots.length,3);assert.equal(ui.state().spots[0].locationId,'location-1');
 for(const route of [a,b]){await ui.$('[data-select-rotation="'+route+'"]').click();assert.equal(ui.$('.spot-name-label').textContent,'Shared name');assert.ok(ui.$('.city-section-header').textContent.includes('Arak'));assert.equal(ui.all('.spot-ore').length,3);assert.equal(ui.all('.spot-name').length,0);assert.equal(ui.all('.entry-city').length,0);assert.equal(ui.all('.add-ore').length,0);}
 await ui.$('[data-action=edit-general]').click();assert.equal(ui.state().settings.view,'general');assert.equal(ui.state().settings.selectedLocationId,'location-1');
});
test('General supports every ore type and removal preserves all previously collected units',async()=>{
 const ui=loaded(),a=await makeRoute(ui);const qty=ui.$('[data-field=quantity][data-ore="gold"]');qty.value='5';await qty.emit('input');await goGeneral(ui);
 const id=ui.state().spots[0].id;
 for(const ore of ORES.filter(o=>!['copper','gold'].includes(o.id))){await ui.$('[data-record="'+id+'"] .add-ore').click();await ui.$('[data-pick-ore="'+ore.id+'"]').click();}
 assert.equal(ui.$('[data-record="'+id+'"] .add-ore').disabled,true);assert.equal(ui.all('[data-record="'+id+'"] .spot-ore').length,14);
 await ui.$('[data-record="'+id+'"] [data-action=remove-ore][data-ore="gold"]').click();assert.equal(ui.$('#ores').textContent,'5');assert.equal(ui.state().rotations[0].collection.gold,5);
 await ui.$('[data-select-rotation="'+a+'"]').click();assert.equal(ui.all('.spot-ore').length,13);assert.equal(ui.$('#ores').textContent,'5');
});
test('city minimize/expand changes retained DOM through animated wrappers and persists each preference',async()=>{
 const ui=loaded(),row=ui.$('.spot-name'),toggle=ui.$('[data-city-tile="location-0"] [data-toggle-city]');
 await toggle.click();assert.equal(ui.state().locations[0].open,false);assert.ok(ui.$('#catalog-body').classList.contains('is-collapsed'));assert.equal(ui.$('#catalog-body').getAttribute('inert'),'');assert.equal(ui.$('.spot-name'),row);
 const reload=launch(ui.saved);assert.equal(reload.$('[data-city-tile="location-0"] [data-toggle-city]').getAttribute('aria-expanded'),'false');
 await reload.$('#toggle-scope-city').click();assert.equal(reload.state().locations[0].open,true);assert.equal(reload.$('#catalog-body').getAttribute('inert'),null);
 await makeRoute(reload);const group=reload.$('[data-city-group]'),spot=reload.$('.completion-check');
 await group.querySelector('[data-toggle-city]').click();assert.ok(group.classList.contains('is-collapsed'));assert.equal(reload.$('[data-city-content]').getAttribute('inert'),'');assert.equal(reload.$('.completion-check'),spot);
 await reload.$('[data-city-tile="location-0"] [data-toggle-city]').click();assert.equal(reload.state().locations[0].open,true);
});
test('all fourteen tooltips use official levels, support focus and do not use native hard-cut titles',async()=>{
 const ui=loaded();
 for(const ore of ORES){const button=ui.$('[data-collect="'+ore.id+'"]');assert.equal(button.getAttribute('title'),null);await button.emit('pointerover',{pointerType:'mouse'});assert.equal(ui.$('#ore-tooltip').textContent,'Mining level '+ore.miningLevel);assert.equal(ui.$('#ore-tooltip').getAttribute('aria-hidden'),'false');assert.ok(ui.$('#ore-tooltip').classList.contains('is-visible'));await button.emit('pointerout',{relatedTarget:ui.document.body});assert.equal(ui.$('#ore-tooltip').getAttribute('aria-hidden'),'true');assert.equal(ui.$('#ore-tooltip').classList.contains('is-visible'),false);}
 await ui.$('[data-collect="copper"]').emit('focusin');assert.equal(ui.$('#ore-tooltip').textContent,'Mining level 10');await ui.$('[data-collect="copper"]').emit('focusout');assert.equal(ui.$('#ore-tooltip').getAttribute('aria-hidden'),'true');
 const css=fs.readFileSync(new URL('../styles.css',import.meta.url),'utf8');assert.match(css,/\.ore-tooltip\{position:fixed/);assert.match(css,/transition:opacity \.18s ease,transform \.18s ease/);assert.match(css,/grid-template-rows \.2s ease/);
});
test('removing rotation membership keeps General and collected totals; deleting rotations keeps every General spot',async()=>{
 const ui=loaded(),a=await makeRoute(ui),before=ui.state().spots.length;const qty=ui.$('[data-field=quantity][data-ore="gold"]');qty.value='4';await qty.emit('input');await ui.$('[data-action=delete-spot]').click();
 assert.equal(active(ui).entries.length,0);assert.equal(ui.state().spots.length,before);assert.equal(ui.$('#ores').textContent,'4');
 const deleting=ui.$('#delete-scope').click();await ui.$('#confirm-dialog').close('confirm');await deleting;
 assert.equal(ui.state().rotations.length,0);assert.equal(ui.state().spots.length,before);assert.equal(ui.$('#ores').textContent,'0');assert.equal(ui.state().settings.view,'general');
 await ui.$('#undo').click();assert.equal(ui.state().rotations[0].id,a);
});
test('used General spots require confirmation; cancellation, confirmed deletion and undo preserve data correctly',async()=>{
 const ui=loaded();await makeRoute(ui);let qty=ui.$('[data-field=quantity][data-ore="gold"]');qty.value='7';await qty.emit('input');await makeRoute(ui);qty=ui.$('[data-field=quantity][data-ore="gold"]');qty.value='3';await qty.emit('input');await goGeneral(ui);
 const id=ui.state().spots[0].id,selector='[data-record="'+id+'"] [data-action=delete-spot]';
 const cancel=ui.$(selector).click();assert.equal(ui.$('#confirm-dialog').open,true);await ui.$('#confirm-dialog').close('cancel');await cancel;assert.equal(ui.state().spots.length,3);
 const deleting=ui.$(selector).click();await ui.$('#confirm-dialog').close('confirm');await deleting;assert.equal(ui.state().spots.length,2);assert.ok(ui.state().rotations.every(r=>r.entries.length===0));assert.deepEqual(ui.state().rotations.map(r=>r.collection.gold),[7,3]);
 await ui.$('#undo').click();assert.equal(ui.state().spots.length,3);assert.ok(ui.state().rotations.every(r=>r.entries.length===1));
});
test('rotation ordering, duplication, rename and progress remain independent',async()=>{
 const ui=loaded();await makeRoute(ui);await addFirst(ui);await ui.$('[data-select-city="location-1"]').click();await addFirst(ui);
 const ids=active(ui).entries.map(e=>e.id),dt={setData(){},effectAllowed:''};
 await ui.$('[data-record="'+ids[0]+'"] [data-action=down]').click();assert.deepEqual(active(ui).entries.map(e=>e.id),[ids[1],ids[0],ids[2]]);
 await ui.$('[data-drag="'+ids[1]+'"]').emit('dragstart',{dataTransfer:dt});await ui.$('[data-record="'+ids[2]+'"]').emit('drop',{clientY:200});assert.deepEqual(active(ui).entries.map(e=>e.id),[ids[0],ids[2],ids[1]]);
 await ui.$('[data-drag="'+ids[1]+'"]').emit('keydown',{altKey:true,key:'ArrowUp'});assert.deepEqual(active(ui).entries.map(e=>e.id),[ids[0],ids[1],ids[2]]);
 ui.$('#scope-name').value='Custom rotation';await ui.$('#scope-name').emit('input');await ui.$('#scope-name').emit('focusout');await ui.$('[data-collect="gold"]').click();
 await ui.$('#duplicate-rotation').click();assert.equal(active(ui).name,'Custom rotation copy');assert.equal(ui.$('#ores').textContent,'0');assert.equal(ui.state().spots.length,3);
});
test('history, reset, full backups and history imports retain normalized references and progress',async()=>{
 const ui=loaded();await makeRoute(ui);await ui.$('[data-collect="copper"]').click();await ui.$('#save-session').click();
 await ui.$('#export').click();let file=ui.document.downloads.at(-1);const full=await ui.blobs.get(file.href).text();assert.equal(JSON.parse(full).data.schemaVersion,5);assert.equal(JSON.parse(full).data.spots.length,3);
 const reset=ui.$('#reset').click();await ui.$('#confirm-dialog').close('confirm');await reset;assert.equal(ui.$('#ores').textContent,'0');assert.equal(ui.state().history.length,1);
 const reload=launch(new Map([[STORAGE_KEY,JSON.stringify(createState())]]));await restore(reload,full);assert.equal(reload.$('#ores').textContent,'1');assert.equal(reload.state().spots.length,3);
 await reload.$('#show-history').click();await reload.$('#export-history').click();file=reload.document.downloads.at(-1);assert.equal(JSON.parse(await reload.blobs.get(file.href).text()).kind,'history');
 const source=createState();createRotation(source);adjustCollection(source,'silver',1);saveSession(source);await restore(reload,serializeHistory(source),false);assert.equal(reload.state().history.length,2);await restore(reload,serializeHistory(source),false);assert.equal(reload.state().history.length,2);
 const before=reload.saved.get(STORAGE_KEY);await restore(reload,'{bad',false);assert.equal(reload.saved.get(STORAGE_KEY),before);await reload.$('#close-history').click();assert.equal(reload.$('#mining-view').hidden,false);
});
test('legacy local saves migrate without losing data; corrupt storage is never overwritten',async()=>{
 const old=JSON.parse(fs.readFileSync(new URL('fixtures/legacy-v3.json',import.meta.url),'utf8')),ui=launch(new Map([[STORAGE_KEY,JSON.stringify(old)]]));

 assert.equal(ui.state().schemaVersion,5);assert.equal(ui.state().spots.length,2);assert.equal(ui.$('#ores').textContent,'10');assert.equal(ui.state().rotations.length,3);
 const corrupt=new Map([[STORAGE_KEY,'{bad']]),broken=launch(corrupt);await broken.$('#add-rotation').click();await broken.$('[data-collect="gold"]').click();assert.equal(corrupt.get(STORAGE_KEY),'{bad');assert.equal(broken.$('#storage-warning').hidden,false);
});
test('standalone preview executes the new flow and embeds every available sprite',async()=>{
 const ui=launch(new Map(),'file:///preview.html',true);assert.equal(ui.$('[data-view-general]').textContent,'General');assert.equal(ui.$('#total').textContent,'0');await ui.$('#add-spot').click();assert.equal(ui.state().spots.length,1);await makeRoute(ui);await ui.$('[data-collect="gold"]').click();assert.equal(ui.$('#ores').textContent,'1');
 const html=fs.readFileSync(new URL('../dist/Medivia-Mining-Tracker-Preview.html',import.meta.url),'utf8');assert.ok(!html.includes('src="assets/ores/'));assert.ok(!html.includes('src="app.js"'));assert.ok(!html.includes('>All spots</button>'));
});
test('existing menu, settings, filters and exact donation link remain functional',async()=>{
 const ui=loaded();await ui.$('#copy-link').click();assert.equal(ui.clipboard[0],'https://example.test/mining/');assert.equal(ui.$('.beer-support').getAttribute('href'),'https://buymeacoffee.com/dmcpb');assert.equal(ui.all('.beer-support path').length,4);
 ui.$('#compact').checked=false;await ui.$('#compact').emit('change');assert.equal(ui.state().settings.compact,false);
 ui.$('#with-spots').checked=true;await ui.$('#with-spots').emit('change');assert.equal(ui.all('[data-select-city]').length,2);
 await ui.$('#add-location').click();await ui.$('#cancel-location').click();assert.equal(ui.$('#location-form').hidden,true);
 await makeRoute(ui);ui.$('.completion-check').checked=true;await ui.$('.completion-check').emit('change');await ui.$('[data-filter=remaining]').click();assert.equal(ui.all('[data-record]').length,0);await ui.$('#clear-filters').click();assert.equal(ui.all('[data-record]').length,1);
});

