// Build only. This candidate has its own manifest. The earlier participant
// emission receipt cannot cover a new entry or the corrected consent page.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {devicePackage} from './device-package.mjs';
import {assembleConsent} from './device-consent.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function participantPackage(destination){
 const files=devicePackage(),original=files.get('participant.json');
 if(sha(original)!=='c876430f7682dd464a2d12bdc65d36b396c980e7dfcad941c9b4421f10d512b4')
   throw Error('Unknown participant');
 files.delete('participant.json');
 const translator=Buffer.from(assembleConsent(files.get('translator.mjs').toString()));
 if(sha(translator)!=='ce2906135ecdbce24159afe8dbbf1fe65ede5e9bbe58d22e5b053a26c439b540')
   throw Error('Unknown participant translator');
 const entry='participant-host.mjs';
 files.set('translator.mjs',translator);
 files.set(entry,readFileSync(new URL('./'+entry,import.meta.url)));
 const manifest={...JSON.parse(original),entry,
   files:Array.from(files.keys()).sort().map(path=>({path,sha256:sha(files.get(path))}))};
 files.set('participant.json',Buffer.from(JSON.stringify(manifest,null,2)+'\n'));
 if(destination!==undefined){
   mkdirSync(destination,{mode:0o755});
   for(const [path,bytes] of files)writeFileSync(join(destination,path),bytes,{flag:'wx',mode:0o644});
   const sums=Array.from(files,([name,bytes])=>sha(bytes)+'  '+name+'\n').join('');
   writeFileSync(join(destination,'SHA256SUMS'),sums,{flag:'wx',mode:0o644});
 }
 return files;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==3)throw Error('Expected a new participant output directory');
 console.log(sha(participantPackage(process.argv[2]).get('participant.json'))+'  participant.json');
}
