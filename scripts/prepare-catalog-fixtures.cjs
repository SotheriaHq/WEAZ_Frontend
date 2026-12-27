// Offline, intentionally schematic test assets, not a marketplace seed or live upload.
const { mkdirSync, writeFileSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { deflateSync } = require('node:zlib');
const { createHash } = require('node:crypto');

const WIDTH = 400, HEIGHT = 520;
const views = ['front', 'back', 'left', 'right'];
const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (const value of buffer) {
    crc ^= value;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
};
function pngChunk(type, data) {
  const label = Buffer.from(type), size = Buffer.alloc(4), checksum = Buffer.alloc(4);
  size.writeUInt32BE(data.length); checksum.writeUInt32BE(crc32(Buffer.concat([label, data])));
  return Buffer.concat([size, label, data, checksum]);
}
function renderFixture(kind, view = 0) {
  const palette = kind === 'product' ? [93, 41, 87] : [39, 84, 124];
  const rows = Buffer.alloc(HEIGHT * (WIDTH * 3 + 1));
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const centre = kind === 'collection' ? (x < WIDTH / 2 ? 100 : 300) : 200 + (view === 2 ? -30 : view === 3 ? 30 : 0);
      const half = y < 150 ? 58 : y < 260 ? 45 : Math.min(92, 45 + (y - 260) / 3);
      const folded = kind === 'collection' ? half * .7 : half * (view >= 2 ? .64 : 1);
      const garment = y >= 70 && y <= 455 && Math.abs(x-centre) <= folded;
      const stripe = garment && (x + y + view * 19) % 52 < 8;
      const colour = !garment ? [238,235,227] : stripe ? [177,128,78] : kind === 'collection' && x < WIDTH / 2 ? [93,41,87] : palette;
      const offset = y * (WIDTH * 3 + 1) + 1 + x * 3;
      rows[offset] = colour[0]; rows[offset+1] = colour[1]; rows[offset+2] = colour[2];
    }
  }
  const header = Buffer.alloc(13); header.writeUInt32BE(WIDTH, 0); header.writeUInt32BE(HEIGHT, 4); header[8]=8; header[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',header),pngChunk('IDAT',deflateSync(rows)),pngChunk('IEND',Buffer.alloc(0))]);
}
function makeFixtureBank() {
  const assets = [];
  for (const kind of ['product','design']) {
    views.forEach((view,index)=>assets.push({kind,view,name:`${kind}-${view}.png`,bytes:renderFixture(kind,index)}));
  }
  assets.push({kind:'collection',view:'cover',name:'collection-cover.png',bytes:renderFixture('collection')});
  return { assets, metadata:{
    product:{title:'Synthetic plum weave product',description:'Offline test fixture, not a live listing.',price:72500,variants:[{size:'M',stock:3,colourway:'Plum Copper'}]},
    design:{title:'Synthetic cobalt ceremony design',description:'Offline test fixture, not a live listing.',minPrice:95000,maxPrice:140000},
    collection:{title:'Synthetic weave and ceremony collection',description:'Offline test fixture, not a live listing.'},
  } };
}
function prepareFixtures(directory) {
  const { assets, metadata } = makeFixtureBank();
  mkdirSync(directory,{recursive:true});
  const manifest=assets.map(({bytes,...asset})=>{
    writeFileSync(join(directory,asset.name),bytes);
    return {...asset,width:WIDTH,height:HEIGHT,sha256:createHash('sha256').update(bytes).digest('hex')};
  });
  writeFileSync(join(directory,'manifest.json'),JSON.stringify({metadata,assets:manifest},null,2)+'\n');
  return manifest;
}
if (require.main===module) {
  const directory=resolve(__dirname,'..','test-results','catalog-fixtures');
  console.log(`Prepared ${prepareFixtures(directory).length} deterministic synthetic assets in ${directory}`);
}
module.exports={makeFixtureBank,prepareFixtures};
