import { describe, expect, it, vi } from 'vitest';
import type { MediaItem } from '@/types/media';
import type { CompletionDto, PresignEntry } from '@/api/DesignApi';
import { persistExistingDraftMedia, readExistingDraftMediaBaseline, type DraftMediaPersistenceDeps, type ExistingDraftMediaSession } from './existingDraftMedia';

const designId='fixture-design';
const roles=['FRONT','BACK','LEFT_SIDE','RIGHT_SIDE'];
const localItems:MediaItem[]=roles.map((viewSlot,index)=>({
  id:'local-'+index, file:new File(['media-'+index],viewSlot+'.png',{type:'image/png'}),
  kind:'image',previewUrl:'blob:fixture-'+index,viewSlot,
}));
const uploaded:PresignEntry[]=roles.map((viewSlot,index)=>({fileId:'file-'+index,expectedKey:'expected-'+index,uploadUrl:'https://example.invalid/fixture-'+index,method:'PUT',viewSlot}));
const media = uploaded.map((entry,index)=>({id:'media-'+index,fileUploadId:entry.fileId,viewSlot:roles[index],orderIndex:index,file:{id:entry.fileId,url:'https://example.invalid/media-'+index}}));
const detail=(medias:unknown[]=[],coverMediaId?:string,draftVersion=3)=>({id:designId,status:'DRAFT',draftVersion,medias,coverMediaId});
const baseline=readExistingDraftMediaBaseline(detail(),designId);

function fixture(){
  let server:unknown=detail();
  const session:ExistingDraftMediaSession={};
  const deps={
    read:vi.fn(async()=>server),
    prepare:vi.fn(async(items:MediaItem[])=>items.map(item=>({file:item.file!,viewSlot:item.viewSlot!}))),
    initialize:vi.fn(async()=>({designId,uploads:uploaded})),
    upload:vi.fn(async(_entry:PresignEntry,_file:File)=>{}),
    finalize:vi.fn(async(_id:string,_completions:CompletionDto[],_options:Parameters<DraftMediaPersistenceDeps['finalize']>[2]):Promise<unknown>=>{server=detail(media,'media-2',4);return {id:designId,medias:[]};}),
    idempotencyKey:vi.fn(()=> 'fixture-key'),
    currentScope:vi.fn(()=> 'actor-session'),
  } satisfies DraftMediaPersistenceDeps;
  return {session,deps,setServer:(value:unknown)=>{server=value;}};
}

describe('existing draft visual assets save',()=>{
  it('appends exact four file ids and roles to the same draft; verifies durable order and selected cover independently of finalize response',async()=>{
    const {session,deps}=fixture();
    const saved=await persistExistingDraftMedia(baseline,localItems,2,session,deps);
    expect(deps.initialize).toHaveBeenCalledWith(designId,expect.arrayContaining(roles.map(viewSlot=>expect.objectContaining({viewSlot}))));
    expect(deps.upload).toHaveBeenCalledTimes(4);
    expect(deps.finalize).toHaveBeenCalledWith(designId,uploaded.map((entry,index)=>({
      fileId:entry.fileId,s3Key:entry.expectedKey,actualSize:localItems[index].file!.size,actualMimeType:'image/png',viewSlot:roles[index],
    })),{coverIndex:2,draftVersion:3,idempotencyKey:'fixture-key'});
    expect(saved.rows.map(row=>row.remoteId)).toEqual(media.map(row=>row.id));
    expect(saved.coverId).toBe('media-2');
    expect(session.current).toBeUndefined();
  });
  it('does not allocate twice for a concurrent save activation',async()=>{
    const {session,deps}=fixture();
    const first=persistExistingDraftMedia(baseline,localItems,2,session,deps);
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow(/already being saved/);
    await first;
    expect(deps.initialize).toHaveBeenCalledTimes(1);
  });
  it('retains successful uploads, retries only failed original allocation, then finalizes once',async()=>{
    const {session,deps}=fixture();
    deps.upload.mockImplementationOnce(async()=>{throw new Error('storage failed');});
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow('storage failed');
    expect(deps.finalize).not.toHaveBeenCalled();
    expect(session.current?.completed.size).toBe(3);
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).resolves.toMatchObject({coverId:'media-2'});
    expect(deps.initialize).toHaveBeenCalledTimes(1);
    expect(deps.upload).toHaveBeenCalledTimes(5);
    expect(deps.upload.mock.calls.filter(([entry])=>entry.fileId==='file-0')).toHaveLength(2);
    expect(deps.finalize).toHaveBeenCalledTimes(1);
  });
  it('accepts an ambiguous finalize only after current exact durable readback',async()=>{
    const {session,deps,setServer}=fixture();
    deps.finalize.mockImplementationOnce(async()=>{setServer(detail(media,'media-2',4));throw new Error('response lost');});
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).resolves.toMatchObject({coverId:'media-2'});
    expect(deps.finalize).toHaveBeenCalledTimes(1);
    expect(deps.initialize).toHaveBeenCalledTimes(1);
  });
  it('never reports empty association as success; same batch and finalize key are reused',async()=>{
    const {session,deps}=fixture();
    deps.finalize.mockImplementationOnce(async()=>({id:designId,medias:[]}));
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow(/did not confirm every visual asset/);
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).resolves.toMatchObject({coverId:'media-2'});
    expect(deps.initialize).toHaveBeenCalledTimes(1);
    expect(deps.upload).toHaveBeenCalledTimes(4);
    expect(deps.finalize.mock.calls.map(call=>call[2].idempotencyKey)).toEqual(['fixture-key','fixture-key']);
  });
  it('recovers exact partial attachment with old cover and unchanged version using the same batch once',async()=>{
    const {session,deps,setServer}=fixture();
    deps.finalize.mockImplementationOnce(async()=>{
      setServer(detail(media,undefined,3));
      throw new Error('response lost after attach');
    });
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow(/response lost after attach/);
    expect(session.current?.completed.size).toBe(4);
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).resolves.toMatchObject({coverId:'media-2',draftVersion:4});
    expect(deps.initialize).toHaveBeenCalledTimes(1);
    expect(deps.upload).toHaveBeenCalledTimes(4);
    expect(deps.finalize.mock.calls[1]).toEqual(deps.finalize.mock.calls[0]);
  });
  it('does not replay a partial attachment if version or cover changed or after one incomplete recovery retry',async()=>{
    for(const changed of [detail(media,undefined,4),detail(media,'media-1',3)]){
      const {session,deps,setServer}=fixture();
      deps.finalize.mockImplementationOnce(async()=>{setServer(changed);throw new Error('response lost');});
      await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow('response lost');
      await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow(/changed in another session/);
      expect(deps.finalize).toHaveBeenCalledTimes(1);
      expect(deps.initialize).toHaveBeenCalledTimes(1);
    }
    const {session,deps,setServer}=fixture();
    deps.finalize.mockImplementation(async()=>{setServer(detail(media,undefined,3));throw new Error('still incomplete');});
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow('still incomplete');
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow('still incomplete');
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow(/after retry/);
    expect(deps.finalize).toHaveBeenCalledTimes(2);
    expect(deps.initialize).toHaveBeenCalledTimes(1);
  });
  it('does not infer missing or invalid persisted role from correct file position',async()=>{
    for(const wrongRole of [undefined,'LEFT','invented-slot']){
      const {session,deps,setServer}=fixture();
      const wrong=media.map((row,index)=>index===2?{...row,viewSlot:wrongRole}:row);
      deps.finalize.mockImplementationOnce(async()=>{setServer(detail(wrong,'media-2',4));});
      await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow(/did not confirm every visual asset/);
      await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow(/changed in another session/);
      expect(deps.initialize).toHaveBeenCalledTimes(1);
      expect(deps.finalize).toHaveBeenCalledTimes(1);
    }
    const original=readExistingDraftMediaBaseline(detail([{...media[0],viewSlot:undefined}],'media-0'),designId);
    expect(original.rows[0].viewSlot).toBeUndefined();
  });
  it('does not blindly reallocate after an ambiguous initialization or actor change',async()=>{
    const {session,deps}=fixture();
    deps.initialize.mockRejectedValueOnce(new Error('network interrupted'));
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow(/upload allocation could not be confirmed/);
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow(/Do not start another upload/);
    deps.currentScope.mockReturnValue('other-actor-session');
    await expect(persistExistingDraftMedia(baseline,localItems,2,session,deps)).rejects.toThrow(/earlier media upload/);
    expect(deps.initialize).toHaveBeenCalledTimes(1);
    expect(deps.finalize).not.toHaveBeenCalled();
  });
  it('preserves existing remote rows and cover when adding only missing slots',async()=>{
    const existing=readExistingDraftMediaBaseline(detail(media.slice(0,2),'media-0'),designId);
    const items:MediaItem[]=[
      ...media.slice(0,2).map(row=>({id:row.id,remoteId:row.id,previewUrl:row.file.url,kind:'image' as const,viewSlot:row.viewSlot})),
      ...localItems.slice(2),
    ];
    const {session,deps,setServer}=fixture();
    setServer(detail(media.slice(0,2),'media-0'));
    deps.initialize.mockResolvedValue({designId,uploads:uploaded.slice(2)});
    deps.finalize.mockImplementation(async()=>{setServer(detail(media,'media-0',4));});
    const saved=await persistExistingDraftMedia(existing,items,0,session,deps);
    expect(saved.rows.slice(0,2)).toEqual(existing.rows);
    expect(deps.finalize.mock.calls[0][2]).toMatchObject({coverMediaId:'media-0'});
    expect(deps.upload).toHaveBeenCalledTimes(2);
    const subsequent=items.map((item,index)=>({...item,remoteId:saved.rows[index].remoteId,file:undefined}));
    await persistExistingDraftMedia(saved,subsequent,0,session,deps);
    expect(deps.initialize).toHaveBeenCalledTimes(1);
  });
  it('rejects omitted/reordered persisted rows, remote cover-only changes, and non-draft additions instead of altering moderation',async()=>{
    const existing=readExistingDraftMediaBaseline(detail(media.slice(0,2),'media-0'),designId);
    const items:MediaItem[]=media.slice(0,2).map(row=>({id:row.id,remoteId:row.id,previewUrl:row.file.url,kind:'image',viewSlot:row.viewSlot}));
    const {session,deps}=fixture();
    await expect(persistExistingDraftMedia(existing,[items[1]],0,session,deps)).rejects.toThrow(/removed, reordered/);
    await expect(persistExistingDraftMedia(existing,[items[1],items[0]],0,session,deps)).rejects.toThrow(/removed, reordered/);
    await expect(persistExistingDraftMedia(existing,items,1,session,deps)).rejects.toThrow(/Cover-only/);
    await expect(persistExistingDraftMedia({...baseline,status:'IN_REVIEW'},localItems,0,session,deps)).rejects.toThrow(/only be saved through this draft flow/);
    await expect(persistExistingDraftMedia({...baseline,draftVersion:undefined},localItems,0,session,deps)).rejects.toThrow(/draft version could not be confirmed/);
    expect(deps.initialize).not.toHaveBeenCalled();
    expect(deps.finalize).not.toHaveBeenCalled();
  });
});
