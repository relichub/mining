// Small in-memory DOM fixture for event-handler tests; it does not emulate layout
// or count as browser rendering/clipboard/download verification.
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const decode = value => String(value).replace(/&(amp|lt|gt|quot|#39);/g,(_,v)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[v]));
class Element {
  constructor(tag, document, attributes={}) {this.tagName=tag.toUpperCase();this.ownerDocument=document;this.attributes=attributes;this.children=[];this.parentElement=null;this.listeners={};this.hidden='hidden' in attributes;this.disabled='disabled' in attributes;this.checked='checked' in attributes;this.open=false;this.value=attributes.value||'';this.style={};this.files=[];this.validity='';}
  get id(){return this.attributes.id||'';} get className(){return this.attributes.class||'';} set className(value){this.attributes.class=value;}
  get dataset(){return Object.fromEntries(Object.entries(this.attributes).filter(([k])=>k.startsWith('data-')).map(([k,v])=>[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase()),v]));}
  get classList(){return {toggle:(name,on)=>{const s=new Set(this.className.split(' ').filter(Boolean)); if(on??!s.has(name))s.add(name);else s.delete(name);this.className=[...s].join(' ');},contains:name=>this.className.split(' ').includes(name)};}
  get isConnected(){let p=this;while(p.parentElement)p=p.parentElement;return p===this.ownerDocument;}
  append(child){child.parentElement=this;this.children.push(child);} remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(c=>c!==this);this.parentElement=null;}
  setAttribute(k,v){this.attributes[k]=String(v);} getAttribute(k){return this.attributes[k]??null;}
  removeAttribute(k){delete this.attributes[k];}
  set innerHTML(html){for(const c of this.children)if(typeof c!=='string')c.parentElement=null;this.children=[];parse(html,this,this.ownerDocument);}
  get innerHTML(){return this.children.map(c=>typeof c==='string'?c:c.outerHTML).join('');}
  get outerHTML(){return `<${this.tagName.toLowerCase()} ${Object.entries(this.attributes).map(([k,v])=>`${k}="${v}"`).join(' ')}>${this.innerHTML}</${this.tagName.toLowerCase()}>`;}
  set textContent(text){this.children=[String(text)];} get textContent(){return decode(this.children.map(c=>typeof c==='string'?c:c.textContent).join(''));}
  matches(selector){return selector.split(',').some(s=>match(this,s.trim()));}
  closest(selector){let p=this;while(p){if(p.matches(selector))return p;p=p.parentElement;}return null;}
  querySelectorAll(selector){const result=[];const walk=p=>{for(const c of p.children){if(typeof c==='string')continue;if(c.matches(selector))result.push(c);walk(c);}};walk(this);return result;}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  contains(element){return element===this||this.querySelectorAll('*').includes(element);}
  addEventListener(type,handler,options={}){(this.listeners[type]??=[]).push({handler,once:options.once});}
  dispatchEvent(event){this.emit(event.type,event);return !event.defaultPrevented;}
  async emit(type,props={}){const e={type,target:this,key:'',preventDefault(){this.defaultPrevented=true;},...props};const path=[];for(let p=this;p;p=p.parentElement)path.push(p);const promises=[];for(const p of path){for(const l of [...(p.listeners[type]||[])]){if(l.once)p.listeners[type]=p.listeners[type].filter(x=>x!==l);promises.push(l.handler(e));}}await Promise.all(promises);}
  click(){if(this.disabled)return Promise.resolve();if(this.tagName==='A'&&this.download)this.ownerDocument.downloads.push({href:this.href,filename:this.download});return this.emit('click');}
  focus(){this.ownerDocument.activeElement=this;} select(){} blur(){this.ownerDocument.activeElement=this.ownerDocument.body;return this.emit('focusout');}
  scrollIntoView(){} getBoundingClientRect(){return {top:100,bottom:130,left:100,width:150,height:30};} get scrollHeight(){return this.children.length*36;}
  setCustomValidity(text){this.validity=text;} reportValidity(){return !this.validity;}
  showModal(){this.open=true;} close(value){this.open=false;this.returnValue=value;return this.emit('close');}
}
function match(element,selector){
  const parts=selector.split(/\s+(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)/);const last=parts.pop();
  if(!simple(element,last))return false;
  let ancestor=element.parentElement;
  while(parts.length){const part=parts.pop();while(ancestor&&!simple(ancestor,part))ancestor=ancestor.parentElement;if(!ancestor)return false;ancestor=ancestor.parentElement;}
  return true;
}
function simple(element,selector){
  if(selector==='*')return true;
  const tag=selector.match(/^[a-z][\w-]*/i)?.[0];if(tag&&element.tagName!==tag.toUpperCase())return false;
  for(const [,id] of selector.matchAll(/#([\w-]+)/g))if(element.id!==id)return false;
  for(const [,name] of selector.replace(/\[[^\]]*\]/g,'').matchAll(/\.([\w-]+)/g))if(!element.className.split(' ').includes(name))return false;
  for(const [,key,,quoted,bare] of selector.matchAll(/\[([\w-]+)(?:=(?:(['"])(.*?)\2|([^\]]+)))?\]/g)){if(!(key in element.attributes))return false;const value=quoted??bare;if(value!==undefined&&element.attributes[key]!==value)return false;}
  return true;
}
function parse(html,root,document){
  const stack=[root],voids=new Set(['meta','link','img','input','hr','br']);
  for(const token of html.match(/<!--[\s\S]*?-->|<[^>]*>|[^<]+/g)||[]){
    if(token.startsWith('<!'))continue;
    if(token.startsWith('</')){const tag=token.match(/^<\/([\w-]+)/)?.[1];while(stack.length>1){if(stack.pop().tagName.toLowerCase()===tag)break;}continue;}
    if(token.startsWith('<')){const tag=token.match(/^<([\w-]+)/)?.[1];if(!tag)continue;const attributes={};const rest=token.slice(tag.length+1).replace(/\/?\s*>$/,'');for(const [,key,,quoted,bare] of rest.matchAll(/([\w:-]+)(?:\s*=\s*(?:(['"])([\s\S]*?)\2|([^\s>]+)))?/g))attributes[key]=decode(quoted??bare??'');const node=new Element(tag,document,attributes);stack.at(-1).append(node);if(!voids.has(tag)&&!token.endsWith('/>'))stack.push(node);}
    else stack.at(-1).children.push(token);
  }
}
export function launch(saved=new Map(),address='https://example.test/mining/',standalone=false,htmlOverride=null){
  const document=new Element('document',null);document.ownerDocument=document;document.downloads=[];
  document.createElement=tag=>new Element(tag,document);document.getElementById=id=>document.querySelector(`[id="${id}"]`);document.execCommand=()=>true;
  const html=htmlOverride??readFileSync(new URL(standalone?'../dist/Medivia-Mining-Tracker-Preview.html':'../index.html',import.meta.url),'utf8');
  parse(html.replace(/<script[\s\S]*?<\/script>/g,''),document,document);document.body=document.querySelector('body')||document.querySelector('#medivia-mining-preview');document.activeElement=document.body;
  const blobs=new Map(),globalEvents={},clipboard=[];let blobId=0;
  const sandbox={document,localStorage:{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)},crypto:{randomUUID},navigator:{clipboard:{writeText:async text=>clipboard.push(text)}},location:new URL(address),innerWidth:1200,innerHeight:900,Blob,Event:class {constructor(type,options={}){this.type=type;Object.assign(this,options);}},URL:{createObjectURL:blob=>{const id=`blob:test-${blobId++}`;blobs.set(id,blob);return id;},revokeObjectURL:()=>{}},setTimeout:()=>1,clearTimeout:()=>{},addEventListener:(type,fn)=>(globalEvents[type]??=[]).push(fn),console};
  const model=readFileSync(new URL('../model.js',import.meta.url),'utf8').replaceAll('export ','');
  const app=readFileSync(new URL('../app.js',import.meta.url),'utf8').replace(/^import[^\n]+\n/,'');
  const source=standalone||htmlOverride?html.match(/<script>([\s\S]*?)<\/script>/)[1]:`(()=>{${model}\n${app}\n})()`;
  vm.runInNewContext(source,sandbox,{timeout:5000});
  return {document,saved,blobs,clipboard,$:s=>document.querySelector(s),all:s=>document.querySelectorAll(s),state:()=>JSON.parse(saved.get('medivia-mining-tracker:v1')),emitGlobal:async(type,event)=>Promise.all((globalEvents[type]||[]).map(fn=>fn(event)))};
}
