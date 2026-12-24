import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// A navigation owns its own snapshot. A drawer refresh can happen much
// later than enrollment, a 401 or a read of the stored credential.
export function installReaderOwner(source,lib){
 const parts=lib.drivers.controller;
 function edit(from,to,count=1){
  const hits=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(from)?[i]:[]);
  assert.equal(hits.length,1,from);
  const [i]=hits;
  assert.equal(parts[i].split(from).length,count+1,from);
  parts[i]=parts[i].replaceAll(from,()=>to);
 }
 const method=readFileSync(new URL('../src/reader-owner.js',import.meta.url),'utf8').replaceAll(/\n */g,'');
 edit('const drawerRequest={next:0,merged:0,enter(){','const drawerRequest={next:0,merged:0,'+method+',enter(){this.reader();');
 const part=parts.find(p=>typeof p==='string'&&p.includes('const drawerRequest='));
 const from=part.indexOf('openBrowserUri.active=null;this.page=null;'),to=part.indexOf('el(scope.list)',from);
 assert.ok(from>=0&&to>from);
 edit(part.slice(from,to),'this.page=null;');
 edit('function renderBrowserSurface(){','function renderBrowserSurface(){if(drawerRequest.reader())return;');
 edit('if(a.skipEmpty&&!uri)return;const c=state.browser','if(a.skipEmpty&&!uri)return;drawerRequest.reader();const c=state.browser');
 edit('if(p.skipEmpty&&!uri)return;const page=state.browser','if(p.skipEmpty&&!uri)return;drawerRequest.reader();const page=state.browser');
 edit('openBrowserUri.active={}', 'openBrowserUri.active={signer:readerSigner,key:readerKey,pending:true}',2);
 edit('select(){c.uri=uri;', 'select(){c.doc=null;c.uri=uri;');
 edit('select(){page.uri=uri;', 'select(){if(page.uri!==uri){page.doc=null;page.appStage=null;}page.uri=uri;');
 edit('j.current();doc=(await gql','j.current();d.private=options.requireAuth;doc=(await gql');
 edit('async run(){const call=(name,record)', 'async run(){ticket.private=!!key;const call=(name,record)');
 edit('summary:l.message};renderBrowserSurface();}}','summary:l.message};renderBrowserSurface();}finally{if(openBrowserUri.active===d)drawerRequest.reader();d.pending=false;}}');
 edit("browseText(p.error,{error})))}}","browseText(p.error,{error}))) }finally{if(openBrowserUri.active===ticket)drawerRequest.reader();ticket.pending=false;}}");
 edit('async function stepPersonalAppEvent(event,reset=null){','async function stepPersonalAppEvent(event,reset=null){if(drawerRequest.reader())return;');
 edit('catch(error){if(current())throw error}}','catch(error){if(current())throw error}finally{if(navigation===openBrowserUri.active)drawerRequest.reader()}}');
}
