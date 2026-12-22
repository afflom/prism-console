// Prism's canonical object order is lexical even when the names happen to
// be array indices. Rebuilding an ordinary object would enumerate integers
// first, potentially changing a source digest before verification.
export function canonical(value){
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(item=>canonical(item)??'null').join(',')+']';
 const fields=[];
 for(const key of Object.keys(value).sort()){
   const text=canonical(value[key]);
   if(text!==undefined)fields.push(JSON.stringify(key)+':'+text);
 }
 return '{'+fields.join(',')+'}';
}
