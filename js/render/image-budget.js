// Resize before the first upload. All material clones share the resulting
// THREE.Source, including the copies used by successive deployments.
const resizing = new WeakMap();
export function budgetImage(texture,limit,flip=false) {
  const source=texture.source, image=source.data;
  const size=Math.max(image?.width||0,image?.height||0);
  if (size<=limit || typeof createImageBitmap!=='function') return Promise.resolve(texture);
  let job=resizing.get(source);
  if (!job) {
    job=createImageBitmap(image,{
      resizeWidth:Math.max(1,Math.round(image.width*limit/size)),
      resizeHeight:Math.max(1,Math.round(image.height*limit/size)),
      imageOrientation:flip?'flipY':'none', colorSpaceConversion:'none',
      premultiplyAlpha:'none',resizeQuality:'high'
    }).then(bitmap=>{
      // Do not close the original. It may belong to another source in the loader cache.
      source.data=bitmap;
      source.needsUpdate=true;
    }).catch(()=>{}); // Browsers without bitmap resizing retain the original.
    resizing.set(source,job);
  }
  return job.then(()=>texture);
}

export function suitImages(parser) {
  const decode=parser.loadImageSource.bind(parser);
  const caps=new Map();
  for (const material of parser.json.materials||[]) {
    const pbr=material.pbrMetallicRoughness;
    for (const [slot,size] of [[pbr?.baseColorTexture,1024],[material.normalTexture,512],
        [material.emissiveTexture,512],[pbr?.metallicRoughnessTexture,256],[material.occlusionTexture,256]]) {
      if (!slot) continue;
      const map=parser.json.textures[slot.index];
      const index=map.extensions?.EXT_texture_webp?.source ?? map.source;
      caps.set(index,Math.max(caps.get(index)||0,size));
    }
  }
  parser.loadImageSource=(index,loader)=>decode(index,loader)
    .then(texture=>budgetImage(texture,caps.get(index)??1024));
  return {name:'SuitImages'};
}
