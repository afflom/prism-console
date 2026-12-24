import assert from 'node:assert/strict';

export function installReaderReset(source,lib){
 const parts=lib.drivers.controller;
 function edit(before,after){
  const indices=parts.flatMap((s,i)=>typeof s==='string'&&s.includes(before)?[i]:[]);
  assert.equal(indices.length,1,before);
  const [i]=indices;
  assert.equal(parts[i].split(before).length,2,before);
  parts[i]=parts[i].replace(before,()=>after);
 }
 // Re-check the navigation ticket after deriving the request credentials.
 edit('doc=(await gql(browse.queries[a.query],{[a.variable]:uri},(await browseKey()).options))',
      'const options=(await browseKey()).options;j.current();doc=(await gql(browse.queries[a.query],{[a.variable]:uri},options))');
 edit('fetch(f.file).then(r=>r.json())','fetch(f.file).then(r=>{if(!r.ok)throw Error(String(r.status));return r.json()})');
 // A switch also invalidates completed pages and the Back/Forward list.
 edit('if(changed){openBrowserUri.active=null;this.page=null;',[
  'if(changed){openBrowserUri.active=null;this.page=null;',
  'const {browser,reader}=browse;',
  "Object.assign(state.browser,{uri:'',doc:null,tab:config.display.reader.tabs[reader.tabs.start],history:[],cursor:-1,appStage:null});",
  "if(el(browser.url))el(browser.url).value='';",
  "txt(browser.pill,'');txt(browser.proof,'');renderBrowserSurface();"
 ].join(''));
}
