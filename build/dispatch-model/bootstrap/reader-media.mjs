import assert from 'node:assert/strict';

export function installReaderMedia(source,lib){
 const parts=lib.drivers.controller;
 function edit(from,to){
  const i=parts.findIndex(p=>typeof p==='string'&&p.includes(from));
  assert.ok(i>=0,from);
  assert.equal(parts.reduce((n,p)=>n+(typeof p==='string'?p.split(from).length-1:0),0),1);
  parts[i]=parts[i].replace(from,to);
 }
 // A supplied row may have come from a credentialed collection.
 edit('pending:true};let doc=m;', 'pending:true,private:!!m};let doc=m;');
 edit('function renderMediaStage(a){','function renderMediaStage(a){drawerRequest.reader();');
 edit('if(!e)return;const f=a.mediaUrl', 'if(!e)return;openBrowserUri.active={signer:browseSigner(),key:state.custody?.[browse.collection.credential]||state.custody,pending:false,private:true};state.browser.appStage=null;const f=a.mediaUrl');
}
