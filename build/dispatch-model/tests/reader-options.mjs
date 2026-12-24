// Validate before loading an image or starting Chromium.
export function readerOptions(images,allowCompiler=false,args=process.argv.slice(2)){
 let image=null,compiler=false;
 for(const flag of args){
  if(allowCompiler&&flag==='--compiler'&&!compiler){compiler=true;continue}
  if(!images.includes(flag))throw Error('Unknown reader option '+flag);
  if(image!==null)throw Error('Choose one reader image, received '+image+' and '+flag);
  image=flag;
 }
 return {image,compiler};
}
