import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const encode=wat=>execFileSync('wasm-tools',['parse','-'],{input:wat});
const header=[0,97,115,109,1,0,0,0];
const type=[1,4,1,96,0,0],func=[3,2,1,0],memory=[5,3,1,0,1];
const section=(id,...bytes)=>[id,bytes.length,...bytes];
const body=(...v)=>Buffer.from([...header,...type,...func,...memory,...section(10,1,v.length,...v)]);
const instruction=(...v)=>body(0,...v,11);
const nesting=n=>encode('(module (func '+'block '.repeat(n)+'end '.repeat(n)+'))');
const yes=[
 '(module)','(module (func))','(module (func (local i32 i64 v128) nop))',
 '(module (func i32.const -2147483648 drop i32.const 2147483647 drop))',
 '(module (func i64.const -9223372036854775808 drop i64.const 9223372036854775807 drop))',
 '(module (func i32.const 0 if nop else nop end))','(module (func block loop br 1 end end))',
 '(module (func block i32.const 0 br_table 0 0 1 end))',
 '(module (func block (result i32) i32.const 4 end drop))',
 '(module (memory 1) (func i32.const 0 i32.load offset=4294967295 drop))',
 '(module (memory 1) (func i32.const 0 i32.const 0 i32.const 0 memory.copy))',
 '(module (memory 1) (func i32.const 0 i32.const 1 i32.const 2 memory.fill))',
 '(module (func v128.const i32x4 1 2 3 4 i32x4.extract_lane 3 drop))',
 '(module (func i32.const 1 i32x4.splat i32x4.all_true drop))',
 '(module (func i32.const 1 i32x4.splat i32.const 4 i32x4.replace_lane 0 drop))',
 '(module (memory 1) (func i32.const 0 v128.load drop))'
].map(encode);
yes.push(nesting(4096),Buffer.from([...header,...section(0,0),...section(0,0)]),
 Buffer.from([...header,...section(12,0),...section(10,0),...section(11,0)]),body(1,128,128,2,127,11));
const unsupported=[
 '(module (func i32.const 1 i32.extend8_s drop))','(module (func i32.const 1 i32.extend16_s drop))',
 ...[8,16,32].map(n=>'(module (func i64.const 0 i64.extend'+n+'_s drop))'),
 '(module (func f32.const 1 drop))','(module (func f64.const 0 drop))',
 '(module (func (local f32)))','(module (func ref.null func drop))',
 '(module (func i32.const 0 i8x16.splat drop))',
 '(module (func i32.const 1 i32x4.splat v128.not drop))',
 '(module (type (func)) (table 1 funcref) (func i32.const 0 call_indirect (type 0)))'
].map(encode);
unsupported.push(nesting(4097),body(1,129,128,2,127,11));
const malformed=[
 ...Array.from({length:8},(_,n)=>Buffer.from(header.slice(0,n))),
 ...[[0,97,115,109,2,0,0,0],[0,0,115,109,1,0,0,0],...[ [13,0],[0],[0,128],[0,2,0],[0,128,128,128,128,16],
  [0,128,128,128,128,128,0],[...type,...type],[...type,...func],[...type,...func,10,1,0],
  [...type,...func,10,5,1,2,0,11,11],[...type,3,1,0,2,1,0],[...func,10,4,1,3,0,11],
  [...type,3,3,1,0,0,10,4,1,2,0,11],[10,1,0,12,1,0]].map(x=>[...header,...x])].map(a=>Buffer.from(a)),
 ...[[],[0],[0,11,11],[1,1,11],[0,2,64,11],[0,5,11],[0,4,64,5,5,11,11],[0,2,64,5,11,11],
    [0,65,128],[0,66,255],[0,32,128],[0,40,0],[0,253,12,...Array(15).fill(0)],[0,252,10,0],[0,252,11],
    [0,14,1,0],[0,63],[0,253,27]].map(a=>body(...a)),
 ...[[255],[254],[253,255,2],[253,27,4],[253,28,255],[252,10,0,1],[252,11,1],[63,1],[64,1],
    [65,128,128,128,128,8,26],[66,...Array(9).fill(128),1,26],[65,...Array(5).fill(128),0,26],
    [12,1],[13,1],[14,0,1],[14,1,0,1],[16,128,128,128,128,16],
    [65,0,40,3,0,26],[65,0,44,1,0,26],[65,0,253,0,5,0,26]].map(a=>instruction(...a))
];
for(const [list,valid] of [[yes,true],[unsupported,true],[malformed,false]])for(const [i,b] of list.entries()){
 assert.equal(WebAssembly.validate(b),valid,'standard validation at '+i+' '+b.subarray(0,44).toString('hex'));
}
export function observeBinary(fn,mem,old,bytes,restricted=false){
 const check=b=>{mem.set(b,3<<20);return fn(3<<20,b.length)};
 if(restricted)return [yes[1],yes[2],yes[6],yes[10],yes[12],yes.at(-1)].map(check);
 const accepted=[...yes,old,bytes].map(check),denied=unsupported.map(check),invalid=malformed.map(check);
 assert.ok(accepted.every(x=>x===1));
 assert.ok(denied.every(x=>x===0));
 assert.ok(invalid.every(x=>x===0));
 return {accepted,denied,invalid};
}
