export const markupPolicy={ranks:[{rank:13,forbiddenDockIds:['okay']},{rank:14,forbiddenDockIds:['blocked-item']}]};
export function markupCases(){
 const fields=['opm','uml','prism','pattern','mcp','role'].map(key=>'data-uor-'+key+'="x"');
 const accepted=[],orphan=[],dock=[],stub=[],authority=[],style=[];
 for(const name of ['button','a','BUTTON','A']){
   const valid='<'+name+' title="a > b" '+fields.join(' ')+'></'+name+'>';
   accepted.push(valid,'🌐 Δ'+valid+valid,"<"+name+" title='x > y' "+fields.join(' ')+'>');
   for(const field of fields)orphan.push(valid.replace(field,''));
   for(const delim of [' ','\t','\n'])orphan.push('<'+name+delim+'id="bad"></'+name+'>');
   accepted.push('<ScRipt> <'+name+'> </scripT>','<STYLE> <'+name+'> </style>');
   orphan.push('<script></script><'+name+'>text');
 }
 accepted.push('','Δ','<abbr>word</abbr>','<article>hello</article>','<buttonbox>group</buttonbox>','<header id="prism-viewport-studio"><div id="studio-schema-fields"></div></header>',
 '<div id="prism-viewport-browser"><main id="browser-view-reader"><span id="browser-view-links"><span id="browser-view-source"></main>',
 '<nav id="prism-favorites-dock">okay</nav>fav-btn-profile','uor://uor.foundation/app','uor://prism/prisms/account');
 for(const item of ['fav-btn-profile','fav-btn-settings','fav-btn-account','uor://prism/prisms/profile','uor://prism/prisms/account','uor://prism/prisms/settings','blocked-item'])
   dock.push('<nav id="prism-favorites-dock">'+item+'</nav>');
 stub.push('<div id="prism-viewport-studio"></div>','<section id="prism-viewport-browser"></section>');
 for(const omitted of ['reader','links','source'])stub.push('id="prism-viewport-browser" '+['reader','links','source'].filter(k=>k!==omitted).map(k=>'id="browser-view-'+k+'"').join(' '));
 authority.push('uor://person', 'UoR://example-user2/path');
 style.push('<div style="color:red">red</div>','version 1.35.0');
 return [[accepted,null],[orphan,'UNVERIFIED_ORPHAN_SURFACE_FORBIDDEN'],[dock,'REDUNDANT_CHROME_NAVIGATION_FORBIDDEN'],
    [stub,'ENGINEERING_STUB_SURFACE_FORBIDDEN'],[style,'UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN'],[authority,'UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN']]
  .flatMap(([rows,expected])=>rows.map(source=>({source,expected})));
}
export function assignedMarkup(){
 const fields=['opm','uml','prism','pattern','mcp','role'].map(name=>'data-uor-'+name);
 const orphan='UNVERIFIED_ORPHAN_SURFACE_FORBIDDEN';
 const cases=[];
 for(const [index,field] of fields.entries()){
   const others=fields.filter((_,i)=>i!==index).map(name=>name+'="ok"').join(' ');
   for(const text of ['title="'+field+'=x"','x-'+field+'="x"',field+'-extra="x"',field,'value=x'+field, "title='Δ > "+field+"=x'"]){
     cases.push({source:'<a '+others+' '+text+'>test</a>',expected:orphan});
   }
   for(const text of [field+' = "x"',field+" = 'x > y'",field+'=x']){
     cases.push({source:'<button '+others+' '+text+'>test</button>',expected:null});
   }
 }
 return cases;
}
