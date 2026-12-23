import assert from 'node:assert/strict';

// Retain the navigation ticket across awaits only while the identity and
// credential match. A lock and return to the same account also revokes it.
export function installReaderSession(source,lib){
 const parts=lib.drivers.controller;
 function edit(from,to,count=1){
  const hits=parts.filter(p=>typeof p==='string'&&p.includes(from));
  assert.equal(hits.length,1,from);
  const [part]=hits;
  assert.equal(part.split(from).length-1,count,from);
  parts[parts.indexOf(part)]=part.replaceAll(from,to);
 }
 const key='(state.custody?.[browse.collection.credential]||state.custody)';
 const capture='readerSigner=browseSigner(),readerKey='+key+',';
 const current='sameRecord(readerSigner,browseSigner())&&readerKey==='+key;
 edit('d=openBrowserUri.active={}',capture+'d=openBrowserUri.active={}');
 edit('openBrowserUri.active!==d','openBrowserUri.active!==d||!('+current+')',2);
 edit('ticket=openBrowserUri.active={}',capture+'ticket=openBrowserUri.active={}');
 edit('openBrowserUri.active!==ticket','openBrowserUri.active!==ticket||!('+current+')');
 edit('openBrowserUri.active===ticket','openBrowserUri.active===ticket&&'+current);
 edit('const navigation=openBrowserUri.active','const '+capture+'navigation=openBrowserUri.active');
 edit('navigation===openBrowserUri.active&&ticket===stepPersonalAppEvent.active',current+'&&navigation===openBrowserUri.active&&ticket===stepPersonalAppEvent.active');
 edit('if(changed){this.page=null;', 'if(changed){openBrowserUri.active=null;this.page=null;');
}
