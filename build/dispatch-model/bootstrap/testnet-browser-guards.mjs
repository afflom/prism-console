// Install path comparisons into the graphical guard compiler and bind the
// two Testnet actions to their receipt models. The workspace emits the guards.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installation} from './release-install.mjs';
import {recordingInstallation,recordingPath} from '../verifier/recording-input.mjs';
const {source,rules,change,finish}=await installation('recording-input','testnet-browser-guards',recordingInstallation,[590]);
const guards=JSON.parse(readFileSync(new URL('../models/named-testnet-browser-guards.json',import.meta.url)));
Object.assign(source.graph.authoring.browserGuards,guards);
const emit=rules['compiler.controller'].output.value.$map.select.$branch[1].$join;
const i=emit.indexOf('const workspaceGuards={');assert.ok(i>=0);
const test=emit[i+1].$reduce.select.$join.find(part=>part?.$reduce?.as==="guardTerm").$reduce;
assert.equal(test.as,'guardTerm');
const input=$input=>({$input}),join=(...$join)=>({$join}),json=$json=>({$json});
const eq=(...$equal)=>({$equal}),branch=(...$branch)=>({$branch});
const item=n=>({$item:[input('guardTerm'),n]});
const field=selector=>branch(eq({$type:selector},'array'),
 {$reduce:{from:selector,as:'segment',initial:'facts',where:true,select:join(input('segment.current'),'?.[',json(input('segment')),']')}},
 join('facts[',json(selector),']'));
const left=input('leftExpr'),right=input('rightExpr'),op=item(0);
test.select={$let:[['leftExpr',field(item(1))],['rightExpr',branch({$any:[eq(op,'same'),eq(op,'samePresent')]},field(item(2)),json(item(2)))],
 join(input('guardTerm.current'),'&&',branch(eq(op,'samePresent'),join(left,'!=null&&',left,'===',right),
 join(left,branch(eq(op,'maximum'),'<=',branch(eq(op,'greater'),'>','===')),right)))]};
change("if(result.type!=='prism.testnet.instance-observation.v1'||result.releaseReady!==false||result.name!==name||result.owner!==registry.owner)",
 'if(!workspaceGuards.namedObservation({result,name,owner:registry.owner,selected:current}))');
change("if(result.type!=='prism.testnet.workspace-build.v1'||result.releaseReady!==false||result.name!==name||\n     result.head!==reviewed.head||result.owner!==registry.owner||result.compiler.bundleBlake3!==reviewed.selected?.instance||\n     result.successor.baseSource!==result.compiler.sourceBlake3)",
 'if(!workspaceGuards.namedBuild({result,name,owner:registry.owner,selected:reviewed}))');
await finish('workspaceGuards.namedObservation({result,name,owner:registry.owner,selected:current})',()=>[],[recordingPath]);
