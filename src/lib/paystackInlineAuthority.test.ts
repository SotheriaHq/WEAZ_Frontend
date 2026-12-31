import { expect, it, vi } from 'vitest';
const mocked = vi.hoisted(() => {
  let release!: () => void;
  const loading = new Promise<void>(done => { release = done; });
  return { loading, release, resume:vi.fn(()=>({id:'synthetic-transaction'})), cancel:vi.fn() };
});
vi.mock('@paystack/inline-js', async () => {
  await mocked.loading;
  return {default: class FakePopup {
    resumeTransaction=mocked.resume;
    cancelTransaction=mocked.cancel;
  }};
});
import {openPaystackInline} from './paystackInline';
it('does not resume or cancel any provider transaction if authority changes during SDK loading',async()=>{
  let current=true;
  const first=openPaystackInline('synthetic-stale-code',{},()=>current);
  current=false;
  mocked.release();
  expect(await first).toBeNull();
  expect(mocked.resume).not.toHaveBeenCalled();
  expect(mocked.cancel).not.toHaveBeenCalled();
  expect(await openPaystackInline('synthetic-current-code',{},()=>true)).toEqual({id:'synthetic-transaction'});
  expect(mocked.resume).toHaveBeenCalledTimes(1);
  expect(await openPaystackInline('synthetic-other-stale-code',{},()=>false)).toBeNull();
  expect(mocked.resume).toHaveBeenCalledTimes(1);
  expect(mocked.cancel).not.toHaveBeenCalled();
});
