import {randomBytes} from 'node:crypto';
import {initialize,openStorage} from '../publisher/storage.mjs';
export function isolate(){
 const ledgerId=randomBytes(32).toString('hex'),path='build/'+ledgerId+'.sqlite';
 initialize(path,ledgerId);
 const db=openStorage(path,ledgerId);
 process.once('exit',()=>db.close());
 return {ledgerId,workspaceLedger:db.service};
}
