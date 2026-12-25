import {describe,it,expect,vi} from 'vitest';
import {getCatalogResumeKey,rememberCatalogResume,peekCatalogResume,consumeCatalogResume} from './catalogRunwayResume';
describe('catalog resume',()=>{
  it('preserves filter and scroll only for exact viewer, origin route/tab/filter and consumes once',()=>{
    const key=getCatalogResumeKey('visitor-1','/profile/brand?tab=Content&visibility=Public');
    rememberCatalogResume(key,{query:'Navy Silver',y:742,designId:'public-1'});
    expect(peekCatalogResume(getCatalogResumeKey('visitor-2','/profile/brand?tab=Content&visibility=Public'))).toBeUndefined();
    expect(peekCatalogResume(getCatalogResumeKey('visitor-1','/profile/brand?tab=Reviews'))).toBeUndefined();
    const entry=peekCatalogResume(key)!;
    expect(entry).toMatchObject({query:'Navy Silver',y:742,designId:'public-1'});
    expect(consumeCatalogResume(key,entry)).toBe(true);
    expect(peekCatalogResume(key)).toBeUndefined();
  });
  it('never persists expired route state',()=>{
    vi.useFakeTimers();
    try{const key=getCatalogResumeKey('guest','/brand/test');
      rememberCatalogResume(key,{query:'example',y:30,designId:'test'});
      vi.advanceTimersByTime(11*60*1000);
      expect(peekCatalogResume(key)).toBeUndefined();
    } finally{vi.useRealTimers();}
  });
});
