const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { inflateSync } = require('node:zlib');
const { makeFixtureBank } = require('./prepare-catalog-fixtures.cjs');

test('deterministic independent four-view media banks and collection cover',()=>{
  const first=makeFixtureBank(), second=makeFixtureBank();
  const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
  assert.equal(first.assets.length,9);
  assert.equal(new Set(first.assets.map(({bytes})=>digest(bytes))).size,9);
  assert.deepEqual(first.assets.map(({bytes})=>digest(bytes)),second.assets.map(({bytes})=>digest(bytes)));
  assert.deepEqual(first.metadata,second.metadata);
  assert.equal(first.metadata.product.variants.length,1);
  for(const kind of ['product','design']) assert.deepEqual(first.assets.filter(asset=>asset.kind===kind).map(asset=>asset.view),['front','back','left','right']);
  for(const {bytes} of first.assets){
    assert.deepEqual(bytes.subarray(0,8),Buffer.from([137,80,78,71,13,10,26,10]));
    assert.equal(bytes.readUInt32BE(16),400); assert.equal(bytes.readUInt32BE(20),520);
    const chunks=[]; for(let offset=8;offset<bytes.length;){ const size=bytes.readUInt32BE(offset); if(bytes.toString('ascii',offset+4,offset+8)==='IDAT') chunks.push(bytes.subarray(offset+8,offset+8+size)); offset+=size+12; }
    assert.equal(inflateSync(Buffer.concat(chunks)).length,520*(400*3+1));
  }
});
