import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import {languageOf,mapModel,operationFeedback,isLocalHaPath} from '../www/gwi-map-model.js';

const source=await readFile(new URL('../www/gwi-management.js',import.meta.url),'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function data(scope='entry:one'){
 return {scope,network_id:scope.split(':').at(-1),name:scope,entity_id:'sensor.'+scope.replace(':','_'),areas:[{id:'office',name:'Example office'},{id:'studio',name:'Example studio'}],points:[{id:'point',name:'Example point',entity_id:'sensor.'+scope.replace(':','_')+'_point',area_id:null,online:true,is_root:false}],name_candidates:[{station_id:'client',google_name:'Unnamed device',proposed_name:'Example phone',mac_address:'02:00:00:00:00:01'}],rename:{writable:false,state:'request_schema_unverified'}};
}
function fixture(){
 const states={};
 for(const scope of ['entry:one','entry:two']){
  const entity_id='sensor.'+scope.replace(':','_');
  states[entity_id]={state:'quality_data_available',attributes:{gwi_scope:scope,gwi_network_id:scope.split(':').at(-1),gwi_kind:'network',gwi_metric:'diagnosis',device_name:scope,data_source:'google_cloud'}};
  states[entity_id+'_point']={state:'0',attributes:{gwi_scope:scope,gwi_kind:'point',gwi_metric:'clients',gwi_item_id:'point',device_name:'Example point',online:true}};
 }
 return {language:'en',user:{is_admin:true},states};
}
function environment(handler){
 const dom=new JSDOM('<main></main>',{url:'http://ha.example/google-wifi-insights/management',pretendToBeVisual:true});
 const calls=[],copied=[];
 const context=vm.createContext({HTMLElement:dom.window.HTMLElement,document:dom.window.document,customElements:dom.window.customElements,languageOf,mapModel,operationFeedback,isLocalHaPath,navigator:{clipboard:{writeText:async value=>copied.push(value)}}});
 vm.runInContext(source.replace(/^import[^\n]*\n/gm,'').replace(/^export /gm,''),context);
 const card=dom.window.document.createElement('google-wifi-management');dom.window.document.querySelector('main').append(card);
 const hass={...fixture(),callWS:async request=>{calls.push(request);return {response:await (handler?handler(request):data(request.service_data.entity_id==='sensor.entry_two'?'entry:two':'entry:one'))};}};
 card.hass=hass;
 return {dom,card,root:card.shadowRoot,hass,calls,copied};
}
function click(root,text){const b=[...root.querySelectorAll('button')].find(b=>b.textContent===text);assert.ok(b,'Button exists: '+text);b.click();return b;}

function editableEnvironment(count=1,protectedFirst=false){
 const records=new Map(),accepted=new Map();let env;
 for(const scope of ['entry:one','entry:two'])records.set(scope,Array.from({length:count},(_,i)=>({station_id:'client'+i,entity_id:'sensor.'+scope.replace(':','_')+'_client'+i,google_name:i===0&&protectedFirst?'Chosen Google label':'Unnamed device',proposed_name:'HA device '+i,mac_address:'02:00:00:00:00:'+i.toString(16).padStart(2,'0'),manual_review_required:i===0&&protectedFirst,gwi_device_id:'a'.repeat(32)})));
 const response=(scope,record)=>{const d=data(scope),rows=records.get(scope);d.rename={writable:true,enabled:false,editable_names:true,review_acceptance:true,history:[],max_concurrent:3};d.accepted_names=rows.filter(c=>accepted.get(scope+':'+c.station_id)===c.google_name).map(c=>({...c}));d.name_candidates=rows.filter(c=>c.google_name!==c.proposed_name&&!d.accepted_names.some(a=>a.station_id===c.station_id)).map(c=>({...c}));if(record)d.name_result=record;return d;};
 env=environment(request=>{const p=request.service_data,scope=p.entity_id.includes('entry_two')?'entry:two':'entry:one';if(request.service==='get_management')return response(scope);const row=records.get(scope).find(c=>c.entity_id===p.entity_id);assert.ok(row);let record;
  if(request.service==='set_name_review'){if(p.accepted)accepted.set(scope+':'+row.station_id,row.google_name);else accepted.delete(scope+':'+row.station_id);record={...row,state:p.accepted?'accepted':'review'};}
  else{assert.equal(request.service,'rename_client');record={...row,new_name:p.new_name??p.expected_ha_name,kind:'rename',automatic:false,state:'verified'};row.google_name=record.new_name;env.hass.states[row.entity_id].attributes.google_name=row.google_name;if(p.new_name)accepted.set(scope+':'+row.station_id,row.google_name);}
  return response(scope,record);
 });
 for(const rows of records.values())for(const row of rows)env.hass.states[row.entity_id]={state:'Example point',attributes:{google_name:row.google_name}};
 return {...env,records,accepted};
}
function editName(root,value,index=0){const input=root.querySelectorAll('input[data-name-draft]')[index];assert.ok(input);input.value=value;input.dispatchEvent(new input.ownerDocument.defaultView.Event('input'));return input;}

function keepEnvironment({count=3,concurrency=2,handler}={}){
 const records=new Map(),accepted=new Set();let env;
 for(const scope of ['entry:one','entry:two'])records.set(scope,Array.from({length:count},(_,i)=>({station_id:'client'+i,entity_id:'sensor.'+scope.replace(':','_')+'_client'+i,google_name:'Chosen Google label '+i,proposed_name:'HA device '+i,mac_address:'02:00:00:00:00:'+i.toString(16).padStart(2,'0'),manual_review_required:true})));
 const response=(scope,record)=>({...data(scope),rename:{writable:true,enabled:false,review_acceptance:true,editable_names:true,max_concurrent:concurrency,history:[]},name_candidates:records.get(scope).filter(c=>!accepted.has(scope+':'+c.station_id)).map(c=>({...c})),accepted_names:records.get(scope).filter(c=>accepted.has(scope+':'+c.station_id)).map(c=>({...c})),...(record?{name_result:record}:{})});
 env=environment(async request=>{
  const p=request.service_data,scope=p.entity_id.includes('entry_two')?'entry:two':'entry:one';
  if(request.service==='get_management')return response(scope);
  assert.equal(request.service,'set_name_review','Keeping names must never dispatch a Google rename or naming opt-in');
  const row=records.get(scope).find(c=>c.entity_id===p.entity_id);assert.ok(row);
  const approve=()=>{assert.equal(p.accepted,true);assert.equal(p.expected_google_name,row.google_name);assert.equal(p.expected_mac,row.mac_address);accepted.add(scope+':'+row.station_id);return response(scope,{station_id:row.station_id,mac_address:row.mac_address,google_name:row.google_name,state:'accepted'});};
  return handler?handler({request,row,scope,approve,response,env}):approve();
 });
 for(const rows of records.values())for(const row of rows)env.hass.states[row.entity_id]={state:'Example point',attributes:{google_name:row.google_name}};
 return {...env,records,accepted,response};
}
const finishKeep=async card=>{for(let i=0;i<20&&card._busy;i++)await settle();assert.equal(card._busy,false);};
function selectAllReviews(root){const input=root.querySelector('input[aria-label="Select all reviewable devices"]');assert.ok(input);input.click();return input;}

test('keep selected confirms the frozen current names and never renames or opts in',async()=>{
 const {root,card,calls,accepted}=keepEnvironment();await settle();
 selectName(root,0);selectName(root,2);editName(root,'An unused edited target',0);
 click(root,'Keep current Google names for selected');
 assert.match(root.querySelector('.confirmation').textContent,/sends no Google requests/);
 assert.equal(root.querySelectorAll('.confirmation li').length,2);
 assert.match(root.querySelector('.confirmation li').textContent,/Chosen Google label 0/);
 assert.doesNotMatch(root.querySelector('.confirmation').textContent,/An unused edited target/);
 assert.equal(root.querySelector('.confirmation input[type=checkbox]'),null);
 assert.equal(calls.length,1);click(root,'Confirm request');await finishKeep(card);
 const reviews=calls.filter(c=>c.service==='set_name_review');assert.equal(reviews.length,2);
 assert.deepEqual(reviews.map(c=>c.service_data.entity_id),['sensor.entry_one_client0','sensor.entry_one_client2']);
 for(const c of reviews)assert.deepEqual(Object.keys(c.service_data).sort(),['accepted','entity_id','expected_google_name','expected_mac']);
 assert.equal(accepted.size,2);assert.equal(card._data.accepted_names.length,2);assert.equal(card._data.name_candidates.length,1);
 assert.match(root.textContent,/Kept 2 current Google names locally/);assert.equal(root.querySelector('progress').getAttribute('aria-label'),'Keep current Google names progress');assert.equal(card._data.rename.enabled,false);
 assert.equal(calls.some(c=>['rename_client','set_name_sync'].includes(c.service)),false);
});

test('long invalid proposed names and disconnected clients remain selectable for keep only',async()=>{
 const {root,card,hass,calls}=keepEnvironment({count:2});await settle();
 editName(root,'x'.repeat(40),0);editName(root,'Bad\tname',1);
 hass.states['sensor.entry_one_client1'].state='unavailable';card.hass={...hass};
 selectAllReviews(root);assert.equal(root.querySelectorAll('input[data-name-select]:checked').length,2);
 assert.equal(click(root,'Rename selected').disabled,true);assert.equal(click(root,'Rename all eligible').disabled,true);
 assert.equal(click(root,'Keep current Google names for selected').disabled,false);click(root,'Confirm request');await finishKeep(card);
 assert.match(root.textContent,/Kept 2 current Google names locally/);assert.equal(calls.filter(c=>c.service==='set_name_review').length,2);
});

test('bulk keep works during a network outage and does not change automatic naming',async()=>{
 const {root,card,hass,calls}=keepEnvironment();await settle();
 hass.states['sensor.entry_one'].state='unavailable';card.hass={...hass};
 selectAllReviews(root);click(root,'Keep current Google names for selected');click(root,'Confirm request');await finishKeep(card);
 assert.equal(card._data.accepted_names.length,3);assert.equal(card._data.rename.enabled,false);
 assert.equal(calls.filter(c=>c.service==='set_name_review').length,3);
 assert.equal(calls.some(c=>c.service==='rename_client'||c.service==='set_name_sync'),false);
});

test('a disabled automatic opt-in is labelled Disabled even with a retained refusal reason',async()=>{
 const {root,card}=keepEnvironment();await settle();card._data.rename.paused_reason='request_rejected';card._update();
 assert.equal(card._automaticState.textContent,'Disabled');assert.equal(card._nameResume.hidden,true);
 assert.match(root.textContent,/Automatic naming: Disabled/);
});

test('cancelling bulk keep saves no decision and changing a frozen name skips it',async()=>{
 const {root,card,hass,calls}=keepEnvironment({concurrency:1,handler:({row,approve,env})=>{if(row.station_id==='client0')env.hass.states['sensor.entry_one_client1'].attributes.google_name='Changed by another manager';return approve();}});await settle();
 selectAllReviews(root);click(root,'Keep current Google names for selected');click(root,'Cancel');assert.equal(calls.length,1);
 click(root,'Keep current Google names for selected');click(root,'Confirm request');await finishKeep(card);
 assert.deepEqual(calls.filter(c=>c.service==='set_name_review').map(c=>c.service_data.entity_id),['sensor.entry_one_client0','sensor.entry_one_client2']);
 assert.equal(card._batch.results.find(r=>r.index===1).state,'skipped');
});

test('bulk keep bounds concurrency and refreshes once each wave drains',async()=>{
 const pending=new Map();let active=0,peak=0;
 const {root,card,calls}=keepEnvironment({count:5,concurrency:2,handler:({row,approve})=>new Promise(resolve=>{peak=Math.max(peak,++active);pending.set(row.station_id,()=>{active--;resolve(approve());});})});await settle();
 selectAllReviews(root);click(root,'Keep current Google names for selected');click(root,'Confirm request');await settle();
 assert.equal(calls.filter(c=>c.service==='set_name_review').length,2);assert.equal(peak,2);
 pending.get('client1')();await settle();assert.equal(calls.filter(c=>c.service==='get_management').length,1);
 pending.get('client0')();await settle();assert.equal(calls.filter(c=>c.service==='set_name_review').length,4);
 pending.get('client3')();pending.get('client2')();await settle();assert.equal(calls.filter(c=>c.service==='set_name_review').length,5);
 pending.get('client4')();await finishKeep(card);
 assert.equal(peak,2);assert.equal(card._data.accepted_names.length,5);assert.match(root.textContent,/Kept 5 current Google names locally/);
});

for(const bad of ['network','client','mac','name','missing_list','throw'])test('unconfirmed bulk keep stops pending decisions without replay: '+bad,async()=>{
 const {root,card,calls,hass}=keepEnvironment({concurrency:1,handler:({row,scope,response})=>{
  if(bad==='throw')throw Error('Connection closed');
  const record={station_id:row.station_id,mac_address:row.mac_address,google_name:row.google_name,state:'accepted'};
  const d=response(scope,record);d.accepted_names=[{...row}];
  if(bad==='network')d.scope='entry:two';if(bad==='client')record.station_id='other';if(bad==='mac')record.mac_address='02:00:00:00:00:ff';if(bad==='name')record.google_name='Another label';if(bad==='missing_list')d.accepted_names=[];return d;
 }});await settle();selectAllReviews(root);click(root,'Keep current Google names for selected');click(root,'Confirm request');await finishKeep(card);
 assert.equal(calls.filter(c=>c.service==='set_name_review').length,1);assert.equal(card._batch.stopped,true);
 assert.match(root.textContent,/local decision was not confirmed/);assert.doesNotMatch(root.textContent,/Kept 1 current Google/);
 for(let i=0;i<20;i++)card.hass={...hass};assert.equal(calls.filter(c=>c.service==='set_name_review').length,1);
});

test('stopping a local review wave drains sent decisions without dispatching more',async()=>{
 const pending=[];const {root,card,calls}=keepEnvironment({count:5,concurrency:2,handler:({approve})=>new Promise(resolve=>pending.push(()=>resolve(approve())))});await settle();
 selectAllReviews(root);click(root,'Keep current Google names for selected');click(root,'Confirm request');await settle();
 click(root,'Stop pending local decisions');pending[0]();await settle();assert.equal(card._busy,true);pending[1]();await finishKeep(card);
 assert.equal(calls.filter(c=>c.service==='set_name_review').length,2);assert.match(root.textContent,/2 kept · 0 in progress · 0 skipped · 0 to review · 3 not processed/);
});

test('bulk keep respects admin rights, unresolved writes, network changes and Portuguese labels',async()=>{
 const {root,card,hass,calls}=keepEnvironment();await settle();card._data.rename.history=[{station_id:'client1',state:'unconfirmed'}];card._renderContent();card._updateDisabled();
 assert.equal(root.querySelectorAll('input[data-name-select]')[1].disabled,true);selectName(root,0);card.hass={...hass,user:{is_admin:false}};
 assert.equal([...root.querySelectorAll('button')].some(b=>b.textContent==='Keep current Google names for selected'),false);card._confirmKeepSelected();assert.equal(calls.filter(c=>c.service==='set_name_review').length,0);
 card.hass={...hass,user:{is_admin:true},language:'pt-PT'};await settle();if(!root.querySelector('input[data-name-select]').checked)selectName(root,0);click(root,'Manter nomes Google dos selecionados');
 assert.match(root.querySelector('.confirmation').textContent,/não envia pedidos à Google/);click(root,'Cancelar');
 const selector=card._selector;selector.value='entry:two';selector.dispatchEvent(new selector.ownerDocument.defaultView.Event('change'));await settle();
 assert.equal(card._selectedNames.size,0);assert.equal(calls.filter(c=>c.service==='set_name_review').length,0);
});

test('a custom edited target is frozen independently of the HA match and still needs protected-name consent',async()=>{
 const {root,calls,card}=editableEnvironment(1,true);await settle();const input=editName(root,'Preferred Google label');
 click(root,'Apply name in Google');assert.match(root.querySelector('.confirmation').textContent,/Chosen Google label → Preferred Google label/);assert.equal(click(root,'Confirm request').disabled,true);
 input.value='Different DOM value after preview';root.querySelector('.override-consent input').click();click(root,'Confirm request');await settle();
 const sent=calls.find(c=>c.service==='rename_client').service_data;assert.equal(sent.new_name,'Preferred Google label');assert.equal(sent.expected_ha_name,'HA device 0');assert.equal(sent.allow_personalized,true);assert.equal(card._data.rename.enabled,false);assert.equal(card._data.accepted_names.length,1);
});

test('bulk renaming applies each edited target while preserving its original HA identity preview',async()=>{
 const {root,calls}=editableEnvironment(3);await settle();for(let i=0;i<3;i++)editName(root,'Custom '+i,i);
 click(root,'Rename all eligible');assert.match(root.querySelector('.confirmation').textContent,/Unnamed device → Custom 0/);assert.match(root.querySelector('.confirmation').textContent,/Unnamed device → Custom 2/);click(root,'Confirm request');await settle();await settle();
 const sent=calls.filter(c=>c.service==='rename_client');assert.equal(sent.length,3);sent.forEach((c,i)=>{assert.equal(c.service_data.expected_ha_name,'HA device '+i);assert.equal(c.service_data.new_name,'Custom '+i);});assert.match(root.textContent,/3 verified/);assert.equal(calls.some(c=>c.service==='set_name_sync'),false);
});

test('keeping a Google name hides its suggestion and review again restores it without a Google write',async()=>{
 const {root,calls,card}=editableEnvironment(1,true);await settle();click(root,'Keep current Google name');assert.match(root.querySelector('.confirmation').textContent,/No Google request is sent/);click(root,'Confirm request');await settle();
 assert.equal(card._data.name_candidates.length,0);assert.equal(card._data.accepted_names.length,1);assert.match(root.textContent,/Current Google name accepted/);click(root,'Review name again');click(root,'Confirm request');await settle();assert.equal(card._data.name_candidates.length,1);assert.equal(card._data.accepted_names.length,0);
 assert.deepEqual(calls.map(c=>c.service),['get_management','set_name_review','set_name_review']);assert.equal(card._data.rename.enabled,false);assert.equal(root.querySelector('a[href="/config/devices/device/'+('a'.repeat(32))+'"]').textContent,'Open device name controls');
});

test('invalid or unchanged edited names never dispatch and cannot enter a manual batch',async()=>{
 const {root,calls}=editableEnvironment();await settle();for(const value of ['', '  ', 'x'.repeat(64), 'Bad\tname', 'Bad\u200bname', 'Unnamed device']){editName(root,value);click(root,'Apply name in Google');assert.equal(root.querySelector('.confirmation'),null,JSON.stringify(value));assert.equal(click(root,'Rename all eligible').disabled,true);}assert.equal(calls.length,1);
});

test('name drafts retain focus across HA updates, survive refresh and stay bound to the exact preview and network',async()=>{
 const {root,card,hass,records}=editableEnvironment();await settle();const input=editName(root,'Saved draft');input.focus();for(let i=0;i<100;i++)card.hass={...hass};assert.equal(root.activeElement,input);assert.equal(input.value,'Saved draft');
 click(root,'Refresh view');await settle();assert.equal(root.querySelector('input[data-name-draft]').value,'Saved draft');
 const select=card._selector;select.value='entry:two';select.dispatchEvent(new select.ownerDocument.defaultView.Event('change'));await settle();assert.equal(root.querySelector('input[data-name-draft]').value,'HA device 0');select.value='entry:one';select.dispatchEvent(new select.ownerDocument.defaultView.Event('change'));await settle();assert.equal(root.querySelector('input[data-name-draft]').value,'Saved draft');
 records.get('entry:one')[0].proposed_name='New HA identity label';click(root,'Refresh view');await settle();assert.equal(root.querySelector('input[data-name-draft]').value,'New HA identity label');
});

test('an unconfirmed local review response never claims the name was accepted and is not retried',async()=>{
 const row={...data().name_candidates[0],entity_id:'sensor.client'};const {root,card,calls,hass}=environment(request=>({...data(),name_candidates:[row],accepted_names:[],rename:{writable:true,enabled:false,review_acceptance:true},...(request.service==='set_name_review'?{name_result:{state:'accepted',station_id:'wrong',google_name:row.google_name,mac_address:row.mac_address}}:{})}));hass.states[row.entity_id]={state:'Example point',attributes:{google_name:row.google_name}};await settle();click(root,'Keep current Google name');click(root,'Confirm request');await settle();assert.match(root.textContent,/request failed/);assert.doesNotMatch(root.textContent,/Current Google name accepted/);for(let i=0;i<20;i++)card.hass={...hass};assert.equal(calls.filter(c=>c.service==='set_name_review').length,1);
});

test('accepting and reviewing names remains local during a network outage',async()=>{
 const {root,card,hass,calls}=editableEnvironment();await settle();hass.states['sensor.entry_one'].state='unavailable';card.hass={...hass};assert.equal(click(root,'Keep current Google name').disabled,false);click(root,'Confirm request');await settle();assert.equal(card._data.accepted_names.length,1);assert.equal(calls.filter(c=>c.service==='set_name_review').length,1);assert.equal(calls.some(c=>c.service==='rename_client'||c.service==='set_name_sync'),false);
});

test('a later review revision refreshes cached names without erasing confirmed local feedback',async()=>{
 const {root,card,hass,calls}=editableEnvironment();await settle();click(root,'Keep current Google name');click(root,'Confirm request');await settle();assert.match(root.textContent,/Current Google name accepted/);hass.states['sensor.entry_one'].attributes.name_sync={review_revision:1};card.hass={...hass};await settle();assert.equal(calls.filter(c=>c.service==='get_management').length,2);assert.match(root.textContent,/Current Google name accepted/);assert.equal(calls.filter(c=>c.service==='set_name_review').length,1);
});

test('management loads cached data once and retains drafts, focus and scroll during HA updates',async()=>{
 const {card,root,hass,calls}=environment();await settle();
 const select=root.querySelector('select[data-point]');select.value='studio';select.dispatchEvent(new select.ownerDocument.defaultView.Event('change'));select.focus();
 const section=root.querySelector('section');section.scrollTop=125;
 for(let i=0;i<200;i++)card.hass={...hass};
 assert.equal(calls.length,1);assert.equal(calls[0].service,'get_management');
 assert.equal(root.querySelector('select[data-point]'),select);assert.equal(select.value,'studio');assert.equal(root.activeElement,select);assert.equal(section.scrollTop,125);
 assert.match(root.textContent,/Device areas stay unchanged unless area following is enabled/);
 click(root,'Refresh view');await settle();assert.equal(root.querySelector('select[data-point]').value,'studio');
});

test('embedded management follows the shared network while standalone cards keep their selector',async()=>{
 const {card,root,calls}=environment();await settle();
 assert.equal(card._networkLabel.hidden,false);
 card.setConfig({hide_network_selector:true,network_entity:'sensor.entry_two'});await settle();
 assert.equal(card._networkLabel.hidden,true);assert.equal(card._scope,'entry:two');
 assert.equal(calls.at(-1).service_data.entity_id,'sensor.entry_two');
 click(root,'Restart point');click(root,'Confirm request');await settle();
 assert.equal(calls.at(-1).service_data.entity_id,'sensor.entry_two_point');
 card.setConfig({});await settle();assert.equal(card._networkLabel.hidden,false);
});

test('area following is unavailable with an older backend and never writes on load',async()=>{
 const {root,calls}=environment();await settle();
 assert.match(root.textContent,/full integration update and HA restart/);
 assert.equal(root.querySelector('button[data-write="client-areas"]'),null);
 assert.deepEqual(calls.map(c=>c.service),['get_management']);
});

test('area following explicitly saves both scope options to the selected network',async()=>{
 const policies=new Map();
 const {root,card,calls}=environment(request=>{
  const scope=request.service_data.entity_id==='sensor.entry_two'?'entry:two':'entry:one';
  if(request.service==='set_client_area_sync')policies.set(scope,{supported:true,enabled:request.service_data.enabled,include_matched_devices:request.service_data.include_matched_devices});
  return {...data(scope),client_area_sync:policies.get(scope)||{supported:true,enabled:false,include_matched_devices:false}};
 });await settle();
 assert.equal(card._areaFollowToggle.checked,false);assert.equal(card._areaMatchedToggle.checked,false);
 card._areaFollowToggle.checked=true;card._areaMatchedToggle.checked=true;
 click(root,'Save area following');await settle();
 const sent=calls.at(-1);assert.equal(sent.service,'set_client_area_sync');
 assert.deepEqual(JSON.parse(JSON.stringify(sent.service_data)),{entity_id:'sensor.entry_one',enabled:true,include_matched_devices:true});
 assert.match(root.textContent,/settings saved/);assert.equal(card._areaFollowToggle.checked,true);
 card.setConfig({network_entity:'sensor.entry_two'});await settle();
 assert.equal(card._areaFollowToggle.checked,false);assert.equal(card._areaMatchedToggle.checked,false);
 assert.equal(calls.filter(c=>c.service==='set_client_area_sync').length,1);
});

test('area following can be disabled during an outage without sending network actions',async()=>{
 const {root,card,hass,calls}=environment(request=>({...data(),client_area_sync:{supported:true,enabled:request.service==='set_client_area_sync'?request.service_data.enabled:true,include_matched_devices:false}}));
 await settle();hass.states.sensor_entry_one={};hass.states['sensor.entry_one'].state='unavailable';card.hass={...hass};
 card._areaFollowToggle.checked=false;const save=[...root.querySelectorAll('button')].find(b=>b.textContent==='Save area following');
 assert.equal(save.disabled,false);save.click();await settle();
 assert.equal(calls.at(-1).service,'set_client_area_sync');assert.equal(calls.at(-1).service_data.enabled,false);
 assert.equal(calls.some(c=>c.service==='google_action'),false);
});

test('a late area-following response cannot replace another home view',async()=>{
 let reply;
 const {root,card,calls}=environment(request=>request.service==='set_client_area_sync'?new Promise(resolve=>reply=resolve):({...data(request.service_data.entity_id==='sensor.entry_two'?'entry:two':'entry:one'),client_area_sync:{supported:true,enabled:false,include_matched_devices:false}}));
 await settle();card._areaFollowToggle.checked=true;click(root,'Save area following');
 card.setConfig({network_entity:'sensor.entry_two'});
 reply({...data(),client_area_sync:{supported:true,enabled:true,include_matched_devices:false}});await settle();await settle();
 assert.equal(card._scope,'entry:two');assert.equal(card._data.scope,'entry:two');assert.equal(card._areaFollowToggle.checked,false);
 assert.equal(calls.find(c=>c.service==='set_client_area_sync').service_data.entity_id,'sensor.entry_one');
});

test('optional automatic controls start collapsed and retain disclosure state only within their network',async()=>{
 const {card,root,calls}=environment();await settle();
 assert.equal(root.querySelector('.automatic-settings').open,false);
 root.querySelector('.automatic-settings').open=true;root.querySelector('.name-history').open=true;
 click(root,'Refresh view');await settle();
 assert.equal(root.querySelector('.automatic-settings').open,true);assert.equal(root.querySelector('.name-history').open,true);
 card.setConfig({network_entity:'sensor.entry_two'});await settle();
 assert.equal(root.querySelector('.automatic-settings').open,false);assert.equal(root.querySelector('.name-history').open,false);
 assert.equal(calls.filter(c=>c.service!=='get_management').length,0);
});

test('saving an area calls the verified point service and allows clearing it',async()=>{
 const {root,calls}=environment(request=>{
  const value=data();if(request.service==='set_point_area')value.points[0].area_id=request.service_data.area_id;return value;
 });await settle();
 const select=root.querySelector('select[data-point]');select.value='office';click(root,'Save area');await settle();
 assert.equal(calls[1].service,'set_point_area');assert.equal(calls[1].service_data.entity_id,'sensor.entry_one_point');assert.equal(calls[1].service_data.area_id,'office');
 assert.match(root.querySelector('[role=status]').textContent,/saved/);
 root.querySelector('select[data-point]').value='';click(root,'Save area');await settle();assert.equal(calls[2].service_data.area_id,null);
});

test('actions show exact target and network and send only after explicit confirmation',async()=>{
 const {root,calls,card}=environment(request=>request.service==='google_action'?{state:'CREATED'}:data());await settle();
 click(root,'Restart point');assert.equal(calls.length,1);assert.match(root.querySelector('.confirmation').textContent,/Example point.*entry:one/);
 click(root,'Cancel');assert.equal(calls.length,1);
 click(root,'Restart point');click(root,'Confirm request');await settle();
 assert.equal(calls[1].service,'google_action');assert.equal(calls[1].service_data.action,'restart_point');assert.equal(calls[1].service_data.entity_id,'sensor.entry_one_point');assert.match(root.querySelector('[role=status]').textContent,/Completion is not yet confirmed/);
 card._confirm({id:'one',name:'Network',entity_id:'sensor.entry_one',kind:'network'},'restart_network');click(root,'Confirm request');await settle();assert.equal(calls[2].service_data.entity_id,'sensor.entry_one');
});

test('an uncertain action is never labelled complete or automatically repeated',async()=>{
 const {root,hass,card,calls}=environment(request=>request.service==='google_action'?Promise.reject(Error('Delivery unknown')):data());await settle();
 click(root,'Test mesh to primary');click(root,'Confirm request');await settle();assert.match(root.querySelector('[role=status]').textContent,/delivery is unconfirmed/);
 for(let i=0;i<50;i++)card.hass=hass;
 assert.equal(calls.filter(c=>c.service==='google_action').length,1);
});

test('late responses from a previous network cannot change the selected network',async()=>{
 let release;const {root,calls}=environment(request=>request.service_data.entity_id==='sensor.entry_one'?new Promise(resolve=>{release=resolve;}):data('entry:two'));
 const select=root.querySelector('.toolbar select');select.value='entry:two';select.dispatchEvent(new select.ownerDocument.defaultView.Event('change'));await settle();
 assert.equal(calls.length,2);release(data());await settle();assert.equal(select.value,'entry:two');
 click(root,'Restart point');click(root,'Confirm request');await settle();assert.equal(calls.at(-1).service_data.entity_id,'sensor.entry_two_point');
});

test('non-administrators cannot load management and unavailable networks cannot write',async()=>{
 const {root,card,hass,calls}=environment();await settle();const count=calls.length;
 card.hass={...hass,user:{is_admin:false}};assert.match(root.textContent,/administrator is required/);assert.equal(root.querySelectorAll('button[data-write]').length,0);
 assert.equal(calls.length,count);
 card.hass={...hass,states:Object.fromEntries(Object.entries(hass.states).map(([id,state])=>[id,{...state,state:'unavailable'}]))};
 await settle();assert.match(root.textContent,/network is unavailable/);assert.equal(calls.length,count+1);
 assert.equal(calls.at(-1).service,'get_management');assert.ok([...root.querySelectorAll('button[data-write]')].every(b=>b.disabled));
});

test('name suggestions remain read-only, escape provider text and copy only the selected name',async()=>{
 const {root,calls,copied}=environment(()=>{const d=data();d.name_candidates[0].proposed_name='<img src=x onerror=bad>';return d;});await settle();
 assert.equal(root.querySelector('img'),null);assert.match(root.textContent,/Automatic naming starts disabled/);
 click(root,'Copy suggested name');await settle();assert.deepEqual(copied,['<img src=x onerror=bad>']);assert.equal(calls.length,1);
 assert.ok(root.querySelector('.candidate input').readOnly);
});

test('failed loads wait for a manual retry and language follows Home Assistant',async()=>{
 let failed=true;const {root,card,hass,calls}=environment(()=>{if(failed)throw Error('No response');return data();});await settle();
 for(let i=0;i<50;i++)card.hass=hass;
 assert.equal(calls.length,1);assert.match(root.textContent,/Management is unavailable/);
 failed=false;click(root,'Refresh view');await settle();card.hass={...hass,language:'pt-PT'};
 assert.equal(root.querySelector('h1').textContent,'Gestão da rede');assert.match(root.textContent,/Guardar divisão/);assert.equal(calls.length,2);
});

test('operation status follows HA without replacing open controls',async()=>{
 const {root,card,hass}=environment();await settle();const select=root.querySelector('select[data-point]');
 const status={state:'running',attributes:{gwi_scope:'entry:one',gwi_kind:'point',gwi_item_id:'point',gwi_metric:'operation_status',operation_feedback:{phase:'running',action:'test_mesh'}}};
 card.hass={...hass,states:{...hass.states,'sensor.operation':status}};
 assert.equal(root.querySelector('select[data-point]'),select);assert.match(root.querySelector('.action-target:last-child .feedback').textContent,/Running/);
 assert.equal(root.querySelector('[data-action=test_mesh]').disabled,true);
});

test('automatic naming starts only after confirmation of the selected network',async()=>{
 const {root,calls}=environment(request=>{const d=data();d.rename={writable:true,enabled:request.service==='set_name_sync'?request.service_data.enabled:false,history:[]};return d;});await settle();
 click(root,'Enable automatic naming');assert.equal(calls.length,1);assert.match(root.querySelector('.confirmation').textContent,/entry:one/);
 click(root,'Confirm request');await settle();assert.equal(calls[1].service,'set_name_sync');assert.equal(calls[1].service_data.enabled,true);
 click(root,'Disable automatic naming');await settle();assert.equal(calls[2].service_data.enabled,false);
});

test('a selected suggestion sends only the frozen preview and no arbitrary replacement name',async()=>{
 const {root,calls,hass,card}=environment(request=>{const d=data();d.name_candidates[0].entity_id='sensor.client';d.rename={writable:true,enabled:false,history:[]};if(request.service==='rename_client'){d.name_candidates=[];d.name_result={state:'verified'};}return d;});
 hass.states['sensor.client']={state:'Example point',attributes:{google_name:'Unnamed device'}};await settle();card.hass={...hass};
 click(root,'Apply name in Google');assert.equal(calls.length,1);click(root,'Confirm request');await settle();
 assert.equal(calls[1].service,'rename_client');assert.deepEqual({...calls[1].service_data},{entity_id:'sensor.client',expected_google_name:'Unnamed device',expected_mac:'02:00:00:00:00:01',expected_ha_name:'Example phone'});
 assert.match(root.querySelector('[role=status]').textContent,/verified in Google/);
});

test('an unconfirmed name change offers read-only verification and is never resent',async()=>{
 const {root,calls,hass,card}=environment(request=>{const d=data();d.rename={writable:true,enabled:true,paused_reason:'delivery_or_readback_unconfirmed',history:[{request_id:'request',old_name:'Unnamed Device',new_name:'Example phone',state:'unconfirmed',kind:'rename'}]};if(request.service==='verify_name')d.name_result={state:'unconfirmed'};return d;});await settle();
 click(root,'Verify result');await settle();assert.equal(calls[1].service,'verify_name');assert.match(root.querySelector('[role=status]').textContent,/not be repeated automatically/);
 for(let i=0;i<50;i++)card.hass=hass;
 assert.equal(calls.filter(c=>c.service==='rename_client').length,0);
});

test('a verified name change needs a separate confirmation to undo',async()=>{
 const {root,calls}=environment(()=>{const d=data();d.rename={writable:true,enabled:false,history:[{request_id:'request',old_name:'Unnamed Device',new_name:'Example phone',state:'verified',kind:'rename'}]};d.name_result={state:'verified'};return d;});await settle();
 click(root,'Undo name change');assert.equal(calls.length,1);assert.match(root.querySelector('.confirmation').textContent,/Example phone → Unnamed Device/);
 click(root,'Confirm request');await settle();assert.equal(calls[1].service,'undo_name');assert.equal(calls[1].service_data.request_id,'request');
});

test('automatic naming can be disabled while paused and the network is unavailable',async()=>{
 const {root,card,hass,calls}=environment(request=>{const d=data();d.rename={writable:true,enabled:request.service!=='set_name_sync',paused_reason:'delivery_or_readback_unconfirmed',history:[]};return d;});await settle();
 card.hass={...hass,states:Object.fromEntries(Object.entries(hass.states).map(([id,state])=>[id,{...state,state:'unavailable'}]))};
 const disable=[...root.querySelectorAll('button')].find(b=>b.textContent==='Disable automatic naming');assert.equal(disable.disabled,false);disable.click();await settle();
 assert.equal(calls.at(-1).service,'set_name_sync');assert.equal(calls.at(-1).service_data.enabled,false);
});

test('an undone client explains its automatic exclusion and does not offer the obsolete undo',async()=>{
 const {root,calls}=environment(()=>{const d=data();d.rename={writable:true,enabled:true,excluded_station_ids:['client'],history:[{request_id:'rename',station_id:'client',old_name:'Unnamed Device',new_name:'Example phone',state:'verified',kind:'rename'},{request_id:'undo',station_id:'client',old_name:'Example phone',new_name:'Unnamed Device',state:'verified',kind:'undo'}]};return d;});await settle();
 assert.match(root.textContent,/Excluded from automatic naming after undo/);
 assert.equal([...root.querySelectorAll('button')].some(b=>b.textContent==='Undo name change'),false);
 assert.ok([...root.querySelectorAll('button')].some(b=>b.textContent==='Apply name in Google'));
 assert.equal(calls.length,1);
});

function batchEnvironment(handler,{count=3,concurrency=1}={}){
 let env;
 const candidates=Array.from({length:count},(_,i)=>({station_id:'client'+i,entity_id:'sensor.client'+i,google_name:'Unnamed device',proposed_name:'Example device '+i,mac_address:'02:00:00:00:00:'+i.toString(16).padStart(2,'0')}));
 const remaining=new Set(candidates.map(c=>c.entity_id));
 const response=(record)=>{const d=data();d.name_candidates=candidates.filter(c=>remaining.has(c.entity_id));d.rename={writable:true,enabled:false,max_concurrent:concurrency,history:[]};if(record)d.name_result=record;return d;};
 env=environment(async request=>{
  if(request.service==='get_management')return response();
  assert.equal(request.service,'rename_client','Manual batches never enable automatic naming');
  const candidate=candidates.find(c=>c.entity_id===request.service_data.entity_id);
  assert.ok(candidate);
  const record={...candidate,new_name:candidate.proposed_name,kind:'rename',automatic:false,state:'verified'};
  const result=handler?await handler({request,candidate,record,env,response}):record;
  if((result?.name_result??result)?.state==='verified')remaining.delete(candidate.entity_id);
  return result?.scope?result:response(result);
 });
 for(const c of candidates)env.hass.states[c.entity_id]={state:'Example point',attributes:{google_name:c.google_name}};
 env.candidates=candidates;env.response=response;return env;
}
function selectName(root,index){const check=root.querySelectorAll('input[data-name-select]')[index];assert.ok(check);check.click();return check;}

test('names over the Google limit remain editable but cannot be sent individually or in a batch',async()=>{
 const {root,card,calls}=editableEnvironment();await settle();
 const input=root.querySelector('input[data-name-draft]');assert.equal(input.maxLength,32);
 for(const value of ['x'.repeat(33),'😀'.repeat(17)]){
  input.value=value;input.dispatchEvent(new input.ownerDocument.defaultView.Event('input'));
  assert.match(root.textContent,/32-character limit/);assert.equal(input.getAttribute('aria-invalid'),'true');
  assert.equal(card._eligibleNames().length,0);assert.equal(click(root,'Rename all eligible').disabled,true);
  click(root,'Apply name in Google');assert.equal(root.querySelector('.confirmation'),null);
 }
 assert.equal(calls.some(c=>c.service==='rename_client'),false);
 input.value='x'.repeat(32);input.dispatchEvent(new input.ownerDocument.defaultView.Event('input'));
 assert.equal(input.getAttribute('aria-invalid'),'false');assert.equal(card._eligibleNames().length,1);
 input.value='😀'.repeat(16);input.dispatchEvent(new input.ownerDocument.defaultView.Event('input'));
 assert.equal(input.getAttribute('aria-invalid'),'false');assert.equal(card._eligibleNames().length,1);
 assert.equal(calls.some(c=>c.service==='set_name_sync'),false);
});

test('an oversized original HA suggestion shows its limit immediately without truncating it',async()=>{
 const candidate={station_id:'client',entity_id:'sensor.client',google_name:'Unnamed device',proposed_name:'A fictional hallway entrance light switch',mac_address:'02:00:00:00:00:01'};
 const {root,hass,card,calls}=environment(()=>({...data(),name_candidates:[candidate],rename:{writable:true,editable_names:true,enabled:false}}));
 hass.states['sensor.client']={state:'Example point',attributes:{google_name:candidate.google_name}};card.hass={...hass};await settle();
 assert.equal(root.querySelector('input[data-name-draft]').value,candidate.proposed_name);
 assert.match(root.textContent,/32-character limit/);assert.equal(card._eligibleNames().length,0);
 assert.equal(calls.length,1);
});

test('each rejected batch item explains the refusal and the HTTP code without replaying it',async()=>{
 const {root,card,calls,hass}=batchEnvironment(({record})=>({...record,state:'rejected',failure:{reason:'permission_denied',http_status:403,provider_status:'PERMISSION_DENIED'}}));
 await settle();click(root,'Rename all eligible');click(root,'Confirm request');await settle();
 assert.match(root.textContent,/Google refused permission/);assert.match(root.textContent,/HTTP 403 · PERMISSION_DENIED/);
 assert.equal(calls.filter(c=>c.service==='rename_client').length,1);assert.equal(card._data.rename.enabled,false);
 hass.language='pt';card.hass={...hass};await settle();assert.match(root.textContent,/A Google recusou a permissão/);
 assert.equal(calls.filter(c=>c.service==='rename_client').length,1);
});

test('individual rejections retain their reason through state updates',async()=>{
 const {root,card,calls,hass}=batchEnvironment(({record})=>({...record,state:'rejected',failure:{reason:'invalid_argument',http_status:400,provider_status:'INVALID_ARGUMENT'}}));
 await settle();click(root,'Apply name in Google');click(root,'Confirm request');await settle();
 assert.match(root.querySelector('p[role=status]').textContent,/Google refused the supplied value/);
 for(let i=0;i<5;i++)card.hass={...hass};
 assert.match(root.textContent,/HTTP 400 · INVALID_ARGUMENT/);assert.equal(calls.filter(c=>c.service==='rename_client').length,1);
});

test('older rejections disclose the missing details and detect overlength targets',async()=>{
 const d=data();d.rename={writable:true,enabled:false,history:[{request_id:'older',old_name:'Unnamed device',new_name:'A fictional hallway entrance light switch',station_id:'client',state:'rejected'}]};
 const {root,calls}=environment(()=>d);await settle();
 assert.match(root.textContent,/error details were not saved/);assert.match(root.textContent,/32-character limit/);
 assert.equal(calls.length,1);assert.doesNotMatch(root.textContent,/HTTP 400/);
});

test('provider payloads are not rendered as error messages or markup',async()=>{
 const {root}=batchEnvironment(({record})=>({...record,state:'rejected',failure:{reason:'<img src=x>',http_status:'private',provider_status:'private response'}}));
 await settle();click(root,'Rename all eligible');click(root,'Confirm request');await settle();
 assert.doesNotMatch(root.textContent,/private response|<img src=x>/);assert.equal(root.querySelector('img'),null);
});

test('one-time renaming sends only selected frozen proposals after a list confirmation',async()=>{
 const {root,calls,card,hass}=batchEnvironment();await settle();
 assert.equal(click(root,'Rename selected').disabled,true);assert.equal(calls.length,1);
 selectName(root,0);selectName(root,2);assert.match(root.textContent,/2 of 3 eligible/);
 const check=root.querySelector('input[data-name-select]');check.focus();for(let i=0;i<20;i++)card.hass={...hass};
 assert.equal(root.activeElement,check);assert.equal(root.querySelector('input[data-name-select]'),check);assert.equal(check.checked,true);
 click(root,'Rename selected');assert.equal(calls.length,1);const preview=root.querySelector('.confirmation');
 assert.match(preview.textContent,/2 devices.*entry:one/);assert.match(preview.textContent,/does not enable automatic naming/);assert.equal(preview.querySelectorAll('li').length,2);
 assert.doesNotMatch(preview.textContent,/Example device 1/);
 click(root,'Confirm request');await settle();await settle();
 assert.deepEqual(calls.filter(c=>c.service==='rename_client').map(c=>c.service_data.entity_id),['sensor.client0','sensor.client2']);
 assert.deepEqual({...calls[1].service_data},{entity_id:'sensor.client0',expected_google_name:'Unnamed device',expected_mac:'02:00:00:00:00:00',expected_ha_name:'Example device 0'});
 assert.equal(card._data.rename.enabled,false);assert.match(root.textContent,/2 verified · 0 in progress · 0 skipped · 0 to review · 0 not sent/);assert.match(root.textContent,/One-time renaming finished/);
});

test('rename all captures all eligible proposals without requiring selection or automatic mode',async()=>{
 const {root,calls,card}=batchEnvironment();await settle();click(root,'Rename all eligible');
 assert.equal(root.querySelector('.confirmation li').textContent,'Unnamed device → Example device 0 · 02:00:00:00:00:00');
 click(root,'Cancel');assert.equal(calls.length,1);
 click(root,'Rename all eligible');click(root,'Confirm request');await settle();await settle();
 assert.equal(calls.filter(c=>c.service==='rename_client').length,3);assert.equal(card._data.rename.enabled,false);
 assert.match(root.textContent,/3 verified · 0 in progress · 0 skipped · 0 to review · 0 not sent/);
});

test('selection is scoped, supports select-all and prunes changed previews on refresh',async()=>{
 const {root,calls,card,hass,candidates}=batchEnvironment();await settle();
 const all=root.querySelector('input[aria-label="Select all eligible devices"]');all.click();assert.equal(root.querySelectorAll('input[data-name-select]:checked').length,3);
 selectName(root,1);assert.equal(all.indeterminate,true);assert.match(root.textContent,/2 of 3 eligible/);
 candidates[0].proposed_name='New HA label';click(root,'Refresh view');await settle();assert.equal(root.querySelectorAll('input[data-name-select]:checked').length,1);
 hass.states['sensor.client2'].attributes.google_name='Personal name';card.hass={...hass};assert.equal(root.querySelectorAll('input[data-name-select]:checked').length,0);
 const selector=root.querySelector('.toolbar select');selector.value='entry:two';selector.dispatchEvent(new selector.ownerDocument.defaultView.Event('change'));await settle();
 assert.equal(card._selectedNames.size,0);assert.equal(calls.filter(c=>c.service==='rename_client').length,0);
});

for(const outcome of ['unconfirmed','rejected','cancelled','throw','wrong_network','wrong_client'])test('manual batches stop without replay after '+outcome,async()=>{
 const {root,calls,card,hass}=batchEnvironment(({record,response})=>{
  if(outcome==='throw')throw Error('Connection lost');
  if(outcome==='wrong_network')return {...response(record),scope:'entry:two'};
  if(outcome==='wrong_client')return {...record,station_id:'different-client'};
  return {...record,state:outcome};
 });await settle();click(root,'Rename all eligible');click(root,'Confirm request');await settle();
 assert.equal(calls.filter(c=>c.service==='rename_client').length,1);assert.match(root.textContent,/One-time renaming stopped/);assert.match(root.textContent,/0 verified · 0 in progress · 0 skipped · 1 to review · 2 not sent/);
 for(let i=0;i<20;i++)card.hass={...hass};assert.equal(calls.filter(c=>c.service==='rename_client').length,1);
 assert.equal(card._data.rename.enabled,false);
});

test('stop waits for the current response and never starts a second write',async()=>{
 let finish;const {root,calls}=batchEnvironment(({record})=>new Promise(resolve=>{finish=()=>resolve(record);}));
 await settle();click(root,'Rename all eligible');click(root,'Confirm request');await settle();
 assert.match(root.textContent,/1 in progress · 0 of 3 checked/);assert.match(root.textContent,/0 verified · 1 in progress · 0 skipped · 0 to review · 2 not sent/);assert.equal(click(root,'Rename all eligible').disabled,true);
 click(root,'Stop pending requests');assert.match(root.textContent,/requests are still in progress and may complete/);assert.equal(calls.filter(c=>c.service==='rename_client').length,1);
 finish();await settle();assert.equal(calls.filter(c=>c.service==='rename_client').length,1);assert.match(root.textContent,/1 verified · 0 in progress · 0 skipped · 0 to review · 2 not sent/);
});

test('stale candidates are skipped before dispatch and cannot silently change the confirmed batch',async()=>{
 const {root,calls,card,hass}=batchEnvironment(({record,candidate})=>{if(candidate.station_id==='client0')hass.states['sensor.client1'].attributes.google_name='Personal name';return record;});
 await settle();click(root,'Rename all eligible');click(root,'Confirm request');await settle();await settle();
 assert.deepEqual(calls.filter(c=>c.service==='rename_client').map(c=>c.service_data.entity_id),['sensor.client0','sensor.client2']);
 assert.match(root.textContent,/2 verified · 0 in progress · 1 skipped · 0 to review · 0 not sent/);assert.equal(card._data.rename.enabled,false);
});

test('leaving management while a request runs does not dispatch the remainder on return',async()=>{
 let finish;const {root,card,calls,hass}=batchEnvironment(({record})=>new Promise(resolve=>{finish=()=>resolve(record);}));
 await settle();click(root,'Rename all eligible');click(root,'Confirm request');await settle();
 card.remove();finish();await settle();card.ownerDocument.querySelector('main').append(card);card.hass={...hass};await settle();
 assert.equal(calls.filter(c=>c.service==='rename_client').length,1);assert.equal(card._batch.running,false);assert.equal(card._batch.stopped,true);
});

test('loss of administrator rights or a network outage stops a running manual batch',async()=>{
 for(const mode of ['admin','outage']){
  let finish;const {root,card,calls,hass}=batchEnvironment(({record})=>new Promise(resolve=>{finish=()=>resolve(record);}));
  await settle();click(root,'Rename all eligible');click(root,'Confirm request');await settle();
  card.hass=mode==='admin'?{...hass,user:{is_admin:false}}:{...hass,states:{...hass.states,'sensor.entry_one':{...hass.states['sensor.entry_one'],state:'unavailable'}}};
  finish();await settle();assert.equal(calls.filter(c=>c.service==='rename_client').length,1);
 }
});

test('unconfirmed journal entries cannot be selected for a new manual batch',async()=>{
 const {root,card,calls}=batchEnvironment();await settle();card._data.rename.history=[{station_id:'client1',state:'unconfirmed',kind:'rename'}];card._renderContent();card._updateDisabled();
 assert.equal(root.querySelector('input[data-name-select="sensor.client1"]').disabled,true);click(root,'Rename all eligible');assert.equal(root.querySelectorAll('.confirmation li').length,2);
 click(root,'Cancel');assert.equal(calls.length,1);
});

test('manual batch labels follow the Home Assistant language and provider text stays escaped',async()=>{
 const {root,card,hass,candidates,calls}=batchEnvironment();await settle();candidates[0].proposed_name='<img src=x onerror=bad>';click(root,'Refresh view');await settle();
 card.hass={...hass,language:'pt-PT'};click(root,'Renomear todos os elegíveis');assert.match(root.querySelector('.confirmation').textContent,/não ativa a renomeação automática/);assert.equal(root.querySelector('img'),null);
 click(root,'Cancelar');assert.equal(calls.filter(c=>c.service==='rename_client').length,0);
});

test('parallel batches admit three devices and drain each group before the next',async()=>{
 const pending=new Map();let active=0,peak=0;
 const {root,calls,card}=batchEnvironment(({candidate,record,response})=>new Promise(resolve=>{
  peak=Math.max(peak,++active);
  const stale=response(record);stale.points[0].name='Stale response';
  pending.set(candidate.station_id,()=>{--active;resolve(stale);});
 }),{count:7,concurrency:3});
 await settle();assert.match(root.textContent,/Up to 3 devices at once/);
 click(root,'Rename all eligible');assert.match(root.querySelector('.confirmation').textContent,/Up to 3 devices run at once/);
 click(root,'Confirm request');await settle();
 const writes=()=>calls.filter(c=>c.service==='rename_client');
 assert.equal(writes().length,3);assert.match(root.textContent,/3 in progress · 0 of 7 checked/);
 pending.get('client2')();await settle();assert.equal(writes().length,3);assert.match(root.textContent,/1 verified · 2 in progress/);
 pending.get('client0')();await settle();assert.equal(writes().length,3);
 pending.get('client1')();await settle();assert.equal(writes().length,6);
 assert.equal(card._data.points[0].name,'Example point','Out-of-order response snapshots never overwrite the cached refresh');
 pending.get('client5')();pending.get('client4')();pending.get('client3')();await settle();assert.equal(writes().length,7);
 pending.get('client6')();await settle();
 assert.equal(peak,3);assert.equal(active,0);assert.equal(calls.filter(c=>c.service==='get_management').length,4);
 assert.equal(card._data.name_candidates.length,0);assert.equal(card._data.rename.enabled,false);
 assert.deepEqual([...root.querySelectorAll('.notice li')].map(li=>li.textContent),Array.from({length:7},(_,i)=>'Example device '+i+' · Verified'));
 assert.match(root.textContent,/7 verified · 0 in progress · 0 skipped · 0 to review · 0 not sent/);
});

for(const outcome of ['rejected','unconfirmed','throw','stop'])test('parallel batch drains sent requests and stops pending work after '+outcome,async()=>{
 const pending=new Map();const {root,calls,card}=batchEnvironment(({candidate,record})=>new Promise((resolve,reject)=>{
  pending.set(candidate.station_id,()=>outcome==='throw'&&candidate.station_id==='client0'?reject(Error('Lost reply')):resolve({...record,state:candidate.station_id==='client0'&&outcome!=='stop'?outcome:'verified'}));
 }),{count:8,concurrency:3});
 await settle();click(root,'Rename all eligible');click(root,'Confirm request');await settle();
 if(outcome==='stop')click(root,'Stop pending requests');
 pending.get('client0')();await settle();assert.equal(card._batch.running,true);assert.equal(card._batch.active.size,2);
 assert.equal(calls.filter(c=>c.service==='rename_client').length,3);
 pending.get('client2')();pending.get('client1')();await settle();
 assert.equal(calls.filter(c=>c.service==='rename_client').length,3);assert.equal(card._batch.running,false);
 assert.equal(card._batch.results.length,3);assert.equal(card._batch.stopped,true);assert.equal(card._data.rename.enabled,false);
 assert.match(root.textContent,/5 not sent/);assert.match(root.textContent,/One-time renaming stopped/);
});

for(const change of ['navigation','admin','outage','network'])test('parallel replies do not resume after '+change,async()=>{
 const pending=[];const {root,calls,card,hass}=batchEnvironment(({record})=>new Promise(resolve=>pending.push(()=>resolve(record))),{count:6,concurrency:3});
 await settle();click(root,'Rename all eligible');click(root,'Confirm request');await settle();
 const batch=card._batch;
 if(change==='navigation')card.remove();
 else if(change==='admin')card.hass={...hass,user:{is_admin:false}};
 else if(change==='outage')card.hass={...hass,states:{...hass.states,'sensor.entry_one':{...hass.states['sensor.entry_one'],state:'unavailable'}}};
 else {const select=root.querySelector('.toolbar select');select.value='entry:two';select.dispatchEvent(new select.ownerDocument.defaultView.Event('change'));}
 for(const finish of pending)finish();await settle();
 assert.equal(calls.filter(c=>c.service==='rename_client').length,3);assert.equal(batch.running,false);assert.equal(batch.stopped,true);
 if(change==='network')assert.equal(card._scope,'entry:two');
});

test('a failed cached refresh stops later parallel groups without replay',async()=>{
 const {root,calls,hass,card}=batchEnvironment(undefined,{count:6,concurrency:3});await settle();
 const original=hass.callWS;hass.callWS=request=>request.service==='get_management'?Promise.reject(Error('Refresh unavailable')):original(request);
 click(root,'Rename all eligible');click(root,'Confirm request');await settle();
 assert.equal(calls.filter(c=>c.service==='rename_client').length,3);assert.equal(card._batch.refreshFailed,true);
 assert.match(root.textContent,/Remaining requests were not sent/);assert.match(root.textContent,/3 verified .*3 not sent/);
});

for(const concurrency of [undefined,0,-1,'3',99])test('parallel capability is bounded and older backends remain serial: '+concurrency,async()=>{
 const pending=[];const {root,calls}=batchEnvironment(({record})=>new Promise(resolve=>pending.push(()=>resolve(record))),{count:6,concurrency});await settle();
 click(root,'Rename all eligible');click(root,'Confirm request');await settle();
 assert.equal(calls.filter(c=>c.service==='rename_client').length,1);
 click(root,'Stop pending requests');for(const finish of pending)finish();await settle();
});

test('an administrator saves a network-specific parallel limit without enabling or sending renames',async()=>{
 const limits=new Map();
 const {root,card,calls,dom,hass}=environment(request=>{
  const scope=request.service_data.entity_id==='sensor.entry_two'?'entry:two':'entry:one';
  if(request.service==='set_name_concurrency')limits.set(scope,request.service_data.max_concurrent);
  return {...data(scope),rename:{writable:true,enabled:false,concurrency_configurable:true,max_concurrent:limits.get(scope)||3}};
 });await settle();
 const input=root.querySelector('input[type=number]');input.value='5';input.dispatchEvent(new dom.window.Event('input'));input.focus();
 for(let i=0;i<50;i++)card.hass={...hass};assert.equal(root.activeElement,input);assert.equal(input.value,'5');
 click(root,'Save request limit');await settle();assert.deepEqual({...calls.at(-1).service_data},{entity_id:'sensor.entry_one',max_concurrent:5});
 assert.match(root.textContent,/Up to 5 devices/);assert.match(root.textContent,/request limit saved/);assert.equal(card._data.rename.enabled,false);
 card.setConfig({network_entity:'sensor.entry_two'});await settle();assert.equal(root.querySelector('input[type=number]').value,'3');
 assert.equal(calls.filter(c=>c.service!=='get_management').length,1);
});

test('limit validation and local outage settings preserve admin and backend capability checks',async()=>{
 const {root,card,calls,hass}=environment(request=>({...data(),rename:{writable:true,enabled:false,concurrency_configurable:true,max_concurrent:request.service_data.max_concurrent||3}}));await settle();
 for(const value of ['','0','11','2.5']){root.querySelector('input[type=number]').value=value;click(root,'Save request limit');await settle();assert.equal(calls.length,1);}
 assert.match(root.textContent,/whole number/);
 hass.states['sensor.entry_one'].state='unavailable';card.hass={...hass};root.querySelector('input[type=number]').value='1';const save=root.querySelector('button[data-write=name-concurrency]');assert.equal(save.disabled,false);save.click();await settle();
 assert.equal(calls.at(-1).service,'set_name_concurrency');assert.equal(card._data.rename.enabled,false);
 card.hass={...hass,user:{is_admin:false}};assert.equal(root.querySelector('input[type=number]'),null);
 const old=environment(()=>({...data(),rename:{writable:true,max_concurrent:3}}));await settle();assert.equal(old.root.querySelector('input[type=number]'),null);assert.match(old.root.textContent,/configure the request limit/);
});

test('a late limit reply cannot change the limit of another home',async()=>{
 let finish;
 const {card,root}=environment(request=>request.service==='set_name_concurrency'?new Promise(resolve=>finish=resolve):({...data(request.service_data.entity_id==='sensor.entry_two'?'entry:two':'entry:one'),rename:{writable:true,concurrency_configurable:true,max_concurrent:3}}));await settle();
 root.querySelector('input[type=number]').value='8';click(root,'Save request limit');card.setConfig({network_entity:'sensor.entry_two'});
 finish({...data(),rename:{writable:true,concurrency_configurable:true,max_concurrent:8}});await settle();await settle();assert.equal(card._data.scope,'entry:two');assert.equal(root.querySelector('input[type=number]').value,'3');
});

test('a configured limit above three actually admits five requests and still drains before stopping',async()=>{
 const pending=[];const {root,calls,card}=batchEnvironment(({record})=>new Promise(resolve=>pending.push(()=>resolve(record))),{count:8,concurrency:5});await settle();
 click(root,'Rename all eligible');click(root,'Confirm request');await settle();assert.equal(calls.filter(c=>c.service==='rename_client').length,5);assert.equal(card._batch.active.size,5);
 click(root,'Stop pending requests');for(const finish of pending)finish();await settle();await settle();assert.equal(card._batch.running,false);assert.equal(calls.filter(c=>c.service==='rename_client').length,5);assert.equal(card._data.rename.enabled,false);
});

test('completed action messages retain their action and target when HA language changes',async()=>{
 const {root,calls,card,hass}=environment(request=>request.service==='google_action'?{state:'DONE'}:data());await settle();
 click(root,'Test mesh to primary');click(root,'Confirm request');await settle();
 assert.match(card._status.textContent,/Test mesh to primary · Example point: Google reports the operation completed/);
 card.hass={...hass,language:'pt'};assert.match(card._status.textContent,/Testar mesh até ao principal · Example point/);
 assert.equal(calls.filter(c=>c.service==='google_action').length,1);
});

test('a personalized suggestion needs explicit consent and sends only the frozen preview',async()=>{
 const candidate={...data().name_candidates[0],entity_id:'sensor.client',google_name:'Chosen label',name_kind:'personalized',manual_review_required:true,automatic_eligible:false};
 const {root,card,calls,hass}=environment(request=>({...data(),name_candidates:[candidate],rename:{writable:true,enabled:false},...(request.service==='rename_client'?{name_result:{state:'verified'}}:{})}));
 hass.states['sensor.client']={state:'Example point',attributes:{google_name:'Chosen label'}};await settle();
 assert.match(root.textContent,/Personalized Google name/);click(root,'Apply name in Google');
 const consent=root.querySelector('.override-consent input'),confirm=[...root.querySelectorAll('button')].find(b=>b.textContent==='Confirm request');
 assert.equal(confirm.disabled,true);confirm.click();assert.equal(calls.filter(c=>c.service==='rename_client').length,0);
 candidate.proposed_name='Changed after preview';consent.click();assert.equal(confirm.disabled,false);confirm.click();await settle();
 const sent=calls.find(c=>c.service==='rename_client');assert.equal(sent.service_data.expected_ha_name,'Example phone');assert.equal(sent.service_data.allow_personalized,true);
 assert.equal(card._data.rename.enabled,false);assert.equal(calls.some(c=>c.service==='set_name_sync'),false);
});

test('mixed rename-all batches require consent and approve only the protected rows',async()=>{
 const {root,card,calls,hass,candidates}=batchEnvironment(undefined,{count:3,concurrency:3});await settle();
 candidates[0].manual_review_required=true;candidates[0].name_kind='personalized';candidates[0].google_name='Chosen label';hass.states['sensor.client0'].attributes.google_name='Chosen label';card._renderContent();
 click(root,'Rename all eligible');const consent=root.querySelector('.override-consent input');assert.ok(consent);
 assert.equal(click(root,'Confirm request').disabled,true);assert.equal(calls.filter(c=>c.service==='rename_client').length,0);
 consent.click();click(root,'Confirm request');await settle();await settle();
 const writes=calls.filter(c=>c.service==='rename_client');assert.equal(writes.length,3);assert.equal(writes[0].service_data.allow_personalized,true);assert.equal('allow_personalized' in writes[1].service_data,false);
 assert.equal(card._data.rename.enabled,false);
});

test('a changing client inventory refreshes cached suggestions only while the view is idle',async()=>{
 const {root,card,hass,calls}=environment();await settle();const initial=calls.length;
 hass.states['sensor.new_client']={state:'Example point',attributes:{gwi_scope:'entry:one',gwi_kind:'client',gwi_item_id:'new',gwi_metric:'point',google_name:'New factory label',ha_device_name:'Example relay',mac_address:'02:00:00:00:00:09',connected:true}};
 const select=root.querySelector('select[data-point]');select.focus();select.value='studio';select.dispatchEvent(new select.ownerDocument.defaultView.Event('change'));
 card.hass={...hass};await settle();assert.equal(calls.length,initial);assert.equal(root.activeElement,select);
 select.blur();card.hass={...hass};await settle();assert.equal(calls.length,initial+1);assert.equal(calls.at(-1).service,'get_management');assert.equal(root.querySelector('select[data-point]').value,'studio');
 for(let i=0;i<20;i++)card.hass={...hass};await settle();assert.equal(calls.length,initial+1);
 assert.equal(calls.some(c=>c.service==='rename_client'||c.service==='set_name_sync'),false);
});

test('protected-name consent is localized and cancellation never sends a request',async()=>{
 const {root,card,hass,calls}=batchEnvironment();await settle();card._data.name_candidates[0].manual_review_required=true;card._data.name_candidates[0].name_kind='personalized';card.hass={...hass,language:'pt'};
 selectName(root,0);click(root,'Renomear selecionados');assert.match(root.textContent,/nomes protegidos/);assert.equal(click(root,'Confirmar pedido').disabled,true);click(root,'Cancelar');assert.equal(calls.filter(c=>c.service==='rename_client').length,0);
});
