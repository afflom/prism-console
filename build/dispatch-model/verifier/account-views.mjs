const model={$get:[{$input:'ui'},'accountControl']};
export function viewGuard(digest){
 const bounded=(key,min,max)=>{
   const field={$get:[...model.$get,key]};
   return [{$equal:[field,{$integer:field}]},{$atLeast:[field,min]},{$atLeast:[max,field]}];
 };
 return {$all:[...bounded('photoPixels',96,320),...bounded('initialsLength',1,4),
   {$equal:[{$blake3:{$canonical:{$with:[model,{photoPixels:160,initialsLength:2}]}}},digest]}]};
}
