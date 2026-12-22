// Independent installation check. Only the browser transport's receipt lookup
// may differ from the reviewed parent. Ledger rules, kernel, models and other
// drivers must match. Browser tests separately exercise the approved lookup.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
export const cursorInstallation='998c465add8824f962f1ce9c360c498b55d9806eb25969c3b450b240a59d50ef';
export function checkCursorInstallation(parent,source,oldLibrary,library){
 const prior=oldLibrary.drivers.controller[4],updated=library.drivers.controller[4];
 const start=prior.indexOf('const identity=await refresh();');
 const end=prior.indexOf('const registry=cursor?await refresh(cursor):identity;',start);
 assert.ok(start>=0&&end>start);
 const prefix=prior.slice(0,start),suffix=prior.slice(end);
 assert.ok(updated.startsWith(prefix)&&updated.endsWith(suffix));
 const replacement=updated.slice(start,updated.length-suffix.length);
 assert.equal(createHash('sha256').update(replacement).digest('hex'),'0adf16dc062ce243b7d58b046214e872aaefb128c645bdc566f56ba248cdda05');
 const expected=structuredClone(oldLibrary);expected.drivers.controller[4]=updated;
 assert.deepEqual(library,expected);
 assert.deepEqual(source,{...parent,library:source.library});
}
