// Emit only known labels and reproduction commands. Never forward child
// output which may include request bodies, fixture credentials or responses.
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const cached=process.argv[2]==='--cached';
if(process.argv.length!==(cached?3:2))throw Error('Usage: node verification/check.mjs [--cached]');
function run(label,command,args){
  const executable=command==='node'?process.execPath:command;
  const result=spawnSync(executable,args,{cwd:root,stdio:'ignore',timeout:300_000});
  if(result.status===0){
    console.log('- PASS '+label);
    return true;
  }
  console.log('- FAIL '+label+' — reproduce locally with `'+[command,...args].join(' ')+'`');
  process.exitCode=1;
  return false;
}

console.log('### Prism 1.52 isolated identity checks\n');
console.log('Run from the folder containing `prepare.mjs`. No production authorization is tested.\n');
if(cached && ['worker/shim52.mjs','verification/public-log.json'].some(p=>!existsSync(root+p))){
  console.log('- FAIL missing cached inputs — run `node prepare.mjs --fixtures`');
  process.exitCode=1;
}else if(run('Pinned host','node',['prepare.mjs',...cached?[]:['--fixtures']])){
  run('Founding steward setup','node',['--test','verification/founder.test.mjs']);
  if(run('Locked replay dependencies','npm',['ci','--prefix','verification','--ignore-scripts',
    '--include=dev','--include=optional','--no-audit','--no-fund','--prefer-offline'])){
    for(const mode of ['resident','external'])
      run(mode+' directory, restart, grant replay, MCP identity and rotation','node',['verification/replay.mjs','--'+mode]);
  }
}
