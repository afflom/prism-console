// Standalone Linux test. Never send signaling outside the disposable browser
// harness. The browser gets a private Linux network namespace with no uplink.
// These are two isolated contexts on one host, not two physical devices.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

async function link(owner,remote){
 // Exchange only complete local descriptions in memory. Do not log them or
 // enumerate interfaces, candidates or peer addresses.
 try{
   await Promise.all([owner,remote].map(p=>p.evaluate(()=>{
     window.peer=new RTCPeerConnection({iceServers:[]});
     window.gather=async()=>{
       await peer.setLocalDescription();
       if(peer.iceGatheringState!=='complete')await new Promise(resolve=>{
         peer.onicegatheringstatechange=()=>{if(peer.iceGatheringState==='complete')resolve()};
       });
       return peer.localDescription.toJSON();
     };
   })));
   const offer=await remote.evaluate(()=>{
     window.channel=peer.createDataChannel('prism.ledger.v1',{ordered:true});
     return gather();
   });
   const answer=await owner.evaluate(async description=>{
     peer.ondatachannel=event=>{window.channel=event.channel};
     await peer.setRemoteDescription(description);
     return gather();
   },offer);
   await remote.evaluate(description=>peer.setRemoteDescription(description),answer);
   await Promise.all([owner,remote].map(p=>p.waitForFunction(()=>window.channel?.readyState==='open')));
 }catch{throw Error('Private loopback connection unavailable')}
}

async function runPeerFixture(){
 const {chromium,hash,config,unexpected,serve,openTab,connect,apply,present,verifyRow}=await import('./device-fixture.mjs');
 const browser=await chromium.launch({headless:true,args:['--disable-background-networking',
   '--host-resolver-rules=MAP * ~NOTFOUND','--allow-loopback-in-peer-connection',
   // Neither a name service nor a multicast peer exists in this namespace.
   '--disable-features=WebRtcHideLocalIpsWithMdns']});
 let stage='start';
 const run=async()=>{
   const pages=await Promise.all([0,1].map(async()=>{
     const ctx=await browser.newContext({serviceWorkers:'block'});
     await serve(ctx,true);
     return openTab(ctx);
   }));
   const [owner,remote]=pages;
   const noCopy=async()=>assert.equal(await remote.evaluate(async()=>(await indexedDB.databases()).length),0);
   await owner.evaluate(spec=>device.commissionDevice(spec),config);
   await noCopy();
   stage='link';await link(owner,remote);
   stage='connect';await connect(owner,'owner');
   await connect(remote,'remote');
   stage='race';const now=Math.floor(Date.now()/1000);
   const issue={use:'code',iat:now,exp:now+86400,refresh_exp:now+2592000,access:hash('a'),refresh:hash('r')};
   const rotate=i=>({...issue,use:'rotate',presented:issue.refresh,access:hash('a'+i),refresh:hash('r'+i)});
   const race=async(a,b)=>{
     const results=await Promise.all([apply(owner,a),apply(remote,b)]);
     assert.equal(results.filter(r=>r===null).length,1);
     return results.find(Boolean);
   };
   assert.equal((await race(issue,issue)).access,issue.access);
   await verifyRow(owner,issue);
   const winner=await race(rotate(1),rotate(2));
   const selected=[rotate(1),rotate(2)].find(e=>e.access===winner.access);
   assert.ok(selected);
   await verifyRow(owner,selected);
   assert.equal(await apply(remote,present(issue.access)),null);
   assert.deepEqual(await apply(remote,present(winner.access)),{active:true});
   assert.equal(await apply(owner,rotate(3)),null);
   assert.equal(await owner.evaluate(()=>deliveries()),7);
   assert.equal(await remote.evaluate(()=>deliveries()),0);
   await noCopy();
   stage='shutdown';await owner.evaluate(()=>stopChannel());
   await remote.waitForFunction(()=>channel.readyState==='closed');
   await assert.rejects(apply(remote,present(winner.access)));
   await noCopy();
   await verifyRow(owner,selected);
   assert.deepEqual(unexpected,[]);
 };
 let timer;
 try{
   await Promise.race([run(),new Promise((_,reject)=>{
     timer=setTimeout(()=>reject(Error('Local peer fixture timed out '+stage)),12000);
   })]);
 }finally{clearTimeout(timer);await browser.close()}
 console.log('PASS local-only RTCDataChannel, two isolated Chromium contexts, one IndexedDB writer, single issue and rotate, no replica or fallback after disconnect');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(process.argv[2]==='--isolated-fixture'){
   assert.notEqual(readlinkSync('/proc/self/ns/net'),readlinkSync('/proc/'+process.ppid+'/ns/net'));
   await runPeerFixture();
 }else{
   // Never retry on the host network. Chromium needs a default interface
   // for local ICE. A disposable dummy interface sinks all non-local packets.
   const setup=[
     'ip link set lo up',
     'ip link add ledger0 type dummy',
     'ip addr add 192.0.2.1/32 dev ledger0',
     'ip link set ledger0 up',
     'ip route add default dev ledger0',
     'exec "$@"'
   ].join('; ');
   execFileSync('unshare',['--user','--map-root-user','--net','--','/bin/sh','-ec',
     setup,'peer-fixture',process.execPath,process.argv[1],'--isolated-fixture'],
     {timeout:25000,stdio:['ignore','inherit','inherit']});
 }
}
