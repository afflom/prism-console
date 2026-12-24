import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

export function installPlatformView(source,lib){
 const ui=source.models['/artifacts/console-ui-model.json'];
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 assert.ok(!Object.hasOwn(ui.configuration.display,'platform'));
 ui.configuration.display.platform=JSON.parse(read('models/platform-view.json'));
 const parts=lib.drivers.controller;
 const start='export async function loadPlatformData(',end='async function rebuildWorkspace(';
 const index=parts.findIndex(x=>typeof x==='string'&&x.includes(start));
 assert.ok(index>=0);
 const text=parts[index],from=text.indexOf(start),to=text.indexOf(end,from);
 const previous=text.slice(from,to);
 assert.equal(createHash('sha256').update(previous).digest('hex'),'9261ff30fa5dbc08aab8cb0718ba5edc4a6adb126384f375219dd0c81bd11b9d');
 // Retain the typed parser and path traversal, including their exact bytes.
 const typed=previous.slice(previous.indexOf('const parseTypedValue='),previous.indexOf('for(const[k,val,inPl,'));
 assert.ok(typed.startsWith('const parseTypedValue=')&&typed.endsWith(']);'));
 const next=read('src/platform-view.js').replaceAll('\n','').replace('@typedFields@',()=>typed);
 parts[index]=text.slice(0,from)+next+text.slice(to);
}
