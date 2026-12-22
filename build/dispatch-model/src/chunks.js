// The admission kernel checks controls within the chunk containing their
// viewport. Prefer a cut before the next viewport or navigation group.
function stageParts(path,bytes,limit) {
  if(!Number.isSafeInteger(limit)||limit<1)throw Error('Invalid release part size');
  const parts=[],cuts=[];
  if(path==='/index.html'){
    const markers=['<section id="prism-viewport-','<nav id="prism-favorites-dock"'];
    for(let i=bytes.indexOf(60);i>=0;i=bytes.indexOf(60,i+1)){
      if(markers.some(prefix=>{
        for(let j=0;j<prefix.length;j++)if(bytes[i+j]!==prefix.charCodeAt(j))return false;
        return true;
      }))cuts.push(i);
    }
  }
  for(let start=0;start<bytes.length;){
    let end=Math.min(bytes.length,start+limit);
    if(end<bytes.length){
      while(end>start && (bytes[end]&192)===128)end--;
      if(path==='/index.html'){
        const part=bytes.subarray(start,end);
        const tag=part.lastIndexOf(60);
        if(tag>part.lastIndexOf(62))end=start+tag;
        for(let i=cuts.length-1;i>=0;i--){
          if(cuts[i]>start&&cuts[i]<=end){end=cuts[i];break}
        }
      }
    }
    if(end<=start)throw Error('Oversized indivisible item in '+path);
    parts.push(bytes.subarray(start,end));start=end;
  }
  if(!parts.length)throw Error('Empty release asset '+path);
  return parts;
}
