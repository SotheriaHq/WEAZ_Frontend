type InlineImage={id:string;url:string;type?:string;fileId?:string};
type MediaSource={media?:unknown;thumbnail?:unknown;images?:unknown};
const asRecord=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==='object'?value as Record<string,unknown>:null;
const text=(value:unknown):string|undefined=>typeof value==='string'&&value.trim()?value.trim():undefined;
const urlOf=(value:unknown):string|undefined=>text(value)??text(asRecord(value)?.url);
function fileIdOf(value:unknown){
  const row=asRecord(value);const id=text(row?.fileUploadId)??text(row?.id);
  return id&&!id.startsWith('img-')&&!id.startsWith('thumb-')&&!id.startsWith('media-')&&!id.includes('/')?id:undefined;
}
/** Older product image payloads can contain {url} records. Normalize once before the gallery and preload APIs. */
export function getInlineProductImages(product:MediaSource):InlineImage[]{
  const images:InlineImage[]=[];
  const append=(value:unknown,fallbackId:string)=>{
    const url=urlOf(value);if(!url||images.some(item=>item.url===url))return;
    const row=asRecord(value);images.push({id:text(row?.id)??fallbackId,url,type:text(row?.type),fileId:fileIdOf(value)});
  };
  if(Array.isArray(product.media))product.media.forEach((entry,index)=>append(entry,`media-${index}`));
  if(!images.length){append(product.thumbnail,'thumb-0');if(Array.isArray(product.images))product.images.forEach((entry,index)=>append(entry,`img-${index}`));}
  return images;
}
