// Test transport for a standalone CLI process. The host serves Prism MCP over
// process messages, so no listener or external network access is needed.
let sequence=0;
globalThis.fetch=async(input,init)=>{
 const request=new Request(input,init),id=++sequence;
 const message={id,url:request.url,method:request.method,headers:[...request.headers],body:await request.text()};
 return new Promise((resolve,reject)=>{
   const receive=reply=>{
     if(reply.id!==id)return;
     process.off('message',receive);
     if(reply.error)reject(Error(reply.error));
     else resolve(new Response(reply.body||null,{status:reply.status,headers:reply.headers}));
   };
   process.on('message',receive);
   process.send(message,error=>{
     if(error){process.off('message',receive);reject(error);}
   });
 });
};
