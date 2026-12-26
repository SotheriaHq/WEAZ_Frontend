import { describe,expect,it } from 'vitest';
import { getInlineProductImages } from './inlineProductMedia';

describe('inline product gallery response normalization',()=>{
 it('converts legacy image objects before preload, has strings only and deduplicates a matching thumbnail',()=>{
  expect(getInlineProductImages({thumbnail:'https://example.com/a.jpg',images:[{url:'https://example.com/a.jpg'},{url:'https://example.com/b.jpg',fileUploadId:'private-file-id'},null,{},'https://example.com/c.jpg']})).toEqual([
    {id:'thumb-0',url:'https://example.com/a.jpg',type:undefined,fileId:undefined},
    {id:'img-1',url:'https://example.com/b.jpg',type:undefined,fileId:'private-file-id'},
    {id:'img-4',url:'https://example.com/c.jpg',type:undefined,fileId:undefined},
  ]);
 });
 it('keeps canonical media first, preserves actual file identity and falls back from invalid media',()=>{
  expect(getInlineProductImages({media:[{id:'actual-file',url:'https://example.com/media.jpg',type:'IMAGE'},{}],thumbnail:'other'})).toEqual([{id:'actual-file',url:'https://example.com/media.jpg',type:'IMAGE',fileId:'actual-file'}]);
  expect(getInlineProductImages({media:[{}],thumbnail:{url:'https://example.com/fallback.jpg'},images:[{url:42}]})).toEqual([{id:'thumb-0',url:'https://example.com/fallback.jpg',type:undefined,fileId:undefined}]);
 });
});
