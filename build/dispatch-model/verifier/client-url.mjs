import assert from 'node:assert/strict';
// Offline expectations. No URL in this file is dereferenced.
export const accepted=[
 'https://clients.example.org/client.json','https://CHATGPT.COM/oauth/client.json',
 'https://client.example:443/a?x=1','https://client.example/a?next=https://example.org',
 'https://client.example/a/b/c','https://client.example/c%20d','https://client.example/metadata.json?issuer=a',
 'https://8.8.8.8/a','https://172.15.1.1/client','https://172.32.1.1/client','https://100.128.1.1/c',
 'https://client.example/'+('x'.repeat(1024-'https://client.example/'.length))
];
export const denied={
 scheme:['http://clients.example.org/client','client'],
 fragment:['https://client.example/c#part','https://client.example/a\\b'],
 noPath:['https://client.example'],
 authority:['https:///client','https://user@client.example/client','https://example?query=/client'],
 host:['https://[::1]/client','https://:1/client'],
 private:['localhost','a.LOCALHOST','dev.local','a.InTeRnAl'].map(x=>'https://'+x+'/client'),
 numeric:['https://123/client'],
 reserved:['0.1.2.3','10.1.2.3','127.0.0.1','169.254.1.1','192.168.1.3','172.16.1.2','172.31.1.2','100.64.1.2','100.127.1.2','224.0.0.1','255.255.255.255'].map(x=>'https://'+x+'/client'),
 emptyPath:['https://client.example/','https://client.example/?a=b'],
 segments:['a/./client','a/../client','a//b','a/.','a/..'].map(x=>'https://client.example/'+x)
};
export const strict={
 numeric:['127.1','127.0.01.1','0x7f000001','300.1.2.3'].map(x=>'https://'+x+'/c'),
 port:['0','65536','443:80','','-1','port'].map(x=>'https://client.example:'+x+'/c'),
 host:['.bad','a..b','bad.','-bad','bad-','a%2eb'].map(x=>'https://'+x+'/c'),
 format:['https://client.example/a b','https://client.example/\tc',accepted.at(-1)+'x'],
 segments:['%2e','%2E%2e','.%2E','%2e.'].map(x=>'https://client.example/'+x+'/client')
};
export const labels={
 'syntax.clientHost':[['a-B.c2','EXAMPLE','1.2.3.4','x'.repeat(253)],['','-x','a-','a..b','a_b','x'.repeat(254)]],
 'syntax.numericLabel':[['1','123','0'.repeat(253)],['','example','1.1','x','3'.repeat(254)]],
 'syntax.clientUri':[['a','~','!','c'.repeat(1024)],['','a b','\t','é','c'.repeat(1025)]]
};
export const list=x=>Object.entries(x).flatMap(([kind,urls])=>urls.map(url=>[url,kind]));
export function inspectClientUrls(memory,store,lookup,table){
 const out=800000,input=800128;
 const buffer=Buffer.from(memory.buffer);
 const read=at=>buffer.readUInt32LE(at);
 const span=at=>buffer.subarray(read(at),read(at)+read(at+4)).toString();
 let count=0;
 for(const [name,[yes,no]]of Object.entries(labels))for(const text of [...yes,...no]){
   assert.equal(lookup(name)(store(text)),Number(yes.includes(text)),name+' observation '+count++);
 }
 for(const [url,reason] of [...accepted.map(url=>[url,null]),...list(denied),...list(strict)]){
   buffer.writeUInt32LE(1,out);
   const n=buffer.write(url,input);
   lookup('oauth.clientUrl')(out,input,n);
   assert.equal(!!read(out),!!reason,'oauth.clientUrl observation '+count+++' '+url.slice(0,65));
   if(reason){
     assert.equal(span(out),'invalid_client');
     assert.equal(span(out+8),table.messages[reason],url.slice(0,95));
   }
 }
 return count;
}
