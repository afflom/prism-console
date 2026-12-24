// A small page for tests of the console: elements, options and the selectors
// that the workspace editor uses, built from the console's own document model.
class Text{
 constructor(text){this.text=String(text)}
 get textContent(){return this.text}
 set textContent(text){this.text=String(text)}
 cloneNode(){return new Text(this.text)}
 view(){return this.text}
}
class Element{
 constructor(tag,page){Object.assign(this,{tag,page,nodes:[],attributes:{},dataset:{},hidden:false,disabled:false,parent:null,typed:''})}
 get children(){return this.nodes.filter(n=>n instanceof Element)}
 get firstChild(){return this.nodes[0]??null}
 get firstElementChild(){return this.children[0]??null}
 get content(){return this}
 get textContent(){return this.nodes.map(n=>n.textContent).join('')}
 set textContent(text){this.replaceChildren(new Text(text??''))}
 setAttribute(name,value){
  this.attributes[name]=String(value);
  if(name==='id')this.page.ids.set(value,this);else if(name==='hidden'||name==='disabled'||name==='multiple')this[name]=true;else if(name==='value')this.value=value;else if(name==='label')this.label=value;
  else if(name.startsWith('data-'))this.dataset[name.slice(5).replace(/-(\w)/g,(_,c)=>c.toUpperCase())]=String(value);
 }
 removeAttribute(name){delete this.attributes[name];if(name==='size')delete this.size}
 append(...nodes){for(const n of nodes){const node=typeof n==='object'?n:new Text(n);node.remove?.();node.parent=this;this.nodes.push(node)}this.settle()}
 add(node){this.append(node)}
 replaceChildren(...nodes){for(const n of this.nodes)n.parent=null;this.nodes=[];this.append(...nodes)}
 remove(){if(!this.parent)return;const {parent}=this;parent.nodes=parent.nodes.filter(n=>n!==this);this.parent=null;parent.settle()}
 // A list with one choice always has one if it can.
 settle(){const menu=this.tag==='select'?this:this.parent?.tag==='select'?this.parent:null;if(menu&&!menu.multiple&&!menu.options.some(o=>o.selected)){const first=menu.options.find(o=>!o.disabled);if(first)first.selected=true}}
 all(){return this.children.flatMap(n=>[n,...n.all()])}
 get options(){return this.all().filter(n=>n.tag==='option')}
 get selectedOptions(){return this.options.filter(o=>o.selected)}
 get selectedIndex(){return this.options.findIndex(o=>o.selected)}
 set selectedIndex(i){this.options.forEach((o,j)=>{o.selected=j===i})}
 get value(){return this.tag==='select'?this.selectedOptions[0]?.value??'':this.typed}
 set value(value){if(this.tag==='select')this.options.forEach((o,i,all)=>{o.selected=all.findIndex(x=>x.value===String(value))===i});else this.typed=String(value)}
 querySelectorAll(selector){return this.all().filter(n=>selector.split(',').some(s=>s==='[data-node]'?'node' in n.dataset:s==='[data-draft-interface]'?'draftInterface' in n.dataset:n.tag===s))}
 cloneNode(){const copy=new Element(this.tag,this.page);Object.assign(copy,{attributes:{...this.attributes},dataset:{...this.dataset},typed:this.typed,hidden:this.hidden,disabled:this.disabled});copy.append(...this.nodes.map(n=>n.cloneNode()));return copy}
 view(){return [this.tag,this.attributes.id,this.attributes['aria-current'],this.hidden,this.disabled,this.selected,this.multiple,this.size,this.label,this.typed,this.dataset,this.nodes.map(n=>n.view())]}
}
export function smallPage(document,root){
 const page={ids:new Map()};
 const make=node=>{
  if(typeof node!=='object')return new Text(node);
  const item=new Element(node.element,page);
  for(const [k,v] of Object.entries(node.attributes??{}))item.setAttribute(k,v);
  item.append(...(node.children??[]).map(make));
  return item;
 };
 let found=null;
 (function visit(nodes){for(const node of nodes??[])if(typeof node==='object'){if(node.attributes?.id===root)found??=node;else visit(node.children)}})(document);
 page.body=make(found);
 page.document={createElement:tag=>new Element(tag,page),createTextNode:text=>new Text(text),getElementById:id=>page.ids.get(id)??null};
 page.Option=function(text,value=text){const option=new Element('option',page);option.textContent=text;option.value=value;option.selected=false;return option};
 return page;
}
