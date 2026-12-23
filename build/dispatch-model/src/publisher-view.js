function renderPublisherView(ipnsName,manifest){
 const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const page=edgeDisplay.running;
 const facts={ipns:ipnsName,
   sha256:manifest?.sha256,admissionKernelVersion:manifest?.admissionKernelVersion,sourceBlake3:manifest?.sourceBlake3};
 const title=esc(page.title);
 let html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title>'+
 '<style>*{box-sizing:border-box}body{margin:0;background:#101923;color:#eff5fa;font:16px/1.55 system-ui}main{max-width:46rem;margin:8vh auto;padding:0 1.3rem}h1{line-height:1.15;margin:.45em 0}small,a{color:#77e6c6}p{color:#cfdae7}dl,details{background:#182634;border:1px solid #34465a;border-radius:.7rem;padding:1.2rem}dt,label{display:block;font-weight:600}dd,pre,code{font:14px/1.5 monospace;overflow-wrap:anywhere;white-space:pre-wrap;color:#bfcedf;margin:.25rem 0 1rem}dd:last-child{margin:0}nav{display:flex;gap:1.5rem;flex-wrap:wrap}</style></head><body><main>'+
 '<small>'+esc(edgeDisplay.publisher)+'</small><h1>'+title+'</h1><p>'+esc(page.description)+'</p><nav>';
 for(const [label,route] of page.links)html+='<a href="/'+(route==='home'?'':'#'+encodeURIComponent(route))+'">'+esc(label)+'</a>';
 html+='</nav><dl>';
 for(const [label,key] of page.facts)html+='<dt>'+esc(label)+'</dt><dd>'+esc(facts[key])+'</dd>';
 return html+'</dl></main></body></html>';
}
