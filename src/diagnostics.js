// Measure rendered colors synchronously and restore the visitor's settings before painting.
function measureContrast(rows,policy) {
  const root=document.documentElement;
  const saved=['data-theme','data-contrast'].map(name=>[name,root.getAttribute(name)]);
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  const luminance=names=>{
    ctx.clearRect(0,0,1,1);
    for(const name of names){
      const css=policy.colors[name];
      if(!css?.startsWith('--'))throw Error('Unknown contrast token');
      const color=getComputedStyle(root).getPropertyValue(css).trim();
      if(!CSS.supports('color',color))throw Error('Missing contrast color '+name);
      ctx.fillStyle=color;
      ctx.fillRect(0,0,1,1);
    }
    const rgba=ctx.getImageData(0,0,1,1).data;
    if(rgba[3]!==255)throw Error('Contrast requires an opaque base');
    const [r,g,b]=Array.from(rgba,v=>v/255).map(x=>x<=0.04045?x/12.92:((x+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  };
  try{
    root.setAttribute('data-contrast','standard');
    return rows.map(({mode,fg,bg})=>{
      root.setAttribute('data-theme',mode);
      const background=['canvas',bg];
      const x=luminance(background),y=luminance([...background,fg]);
      const ratio=(Math.max(x,y)+.05)/(Math.min(x,y)+.05),minimum=policy.minimumContrast[fg];
      if(!(minimum>=4.5&&minimum<=21))throw Error('Invalid contrast requirement');
      return {mode,fg,bg,minimum,ratio};
    });
  }finally{
    for(const [name,value] of saved)if(value===null)root.removeAttribute(name);else root.setAttribute(name,value);
  }
}
function evaluateDiagnostic(model,journey,results) {
  const policy=journey.diagnostic;
  const blocked=policy.requires.filter(id=>{
    const rows=results.filter(r=>r.id===id);
    return rows.length!==1||rows[0].pass!==true;
  });
  const evidence={blocked};
  const checks={
    registeredInteractions(){
      const drift=model.interactions.filter(spec=>{
        const entry=installedInteractions.get(spec.target+'.'+spec.event);
        return !entry||entry.receiver!==interactionReceiver(spec.target)||
          canonJsonStr(entry.binding)!==canonJsonStr(spec)||
          canonJsonStr(entry.flow)!==canonJsonStr(model.interactionFlows[spec.operation]);
      });
      evidence.registered=installedInteractions.size;
      evidence.drift=drift.map(x=>x.target+'.'+x.event);
      return !drift.length&&installedInteractions.size===model.interactions.length;
    },
    contrastChecks(){
      const samples=measureContrast(model.contrastChecks,policy);
      evidence.samples=samples;
      return samples.length>0&&samples.every(row=>row.ratio>=row.minimum);
    },
    orphanControls(){
      evidence.orphans=document.querySelectorAll('a:not([data-uor-opm]),button:not([data-uor-opm]),[data-uor-opm=""]').length;
      return !evidence.orphans;
    }
  };
  const unique=a=>a.length>0&&a.length===new Set(a).size;
  if(!unique(policy.requires)||!unique(policy.checks)||policy.checks.length!==Object.keys(checks).length)
    throw Error('Incomplete diagnostic policy');
  const rejected=policy.checks.filter(name=>!Object.hasOwn(checks,name)||!checks[name]());
  return {id:journey.id,pass:!blocked.length&&!rejected.length,detail:JSON.stringify({blocked,rejected}),evidence};
}
