const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const vsix = 'C:\\Users\\Admin\\google-antigravity-discord-rpc\\google-antigravity-discord-rpc-0.0.1.vsix';
const buf = fs.readFileSync(vsix);

// minimal zip reader
let off = buf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
while (off >= 0 && off < buf.length - 4) {
  const sig = buf.readUInt32LE(off);
  if (sig !== 0x04034b50) break;
  const method = buf.readUInt16LE(off + 10);
  const compSize = buf.readUInt32LE(off + 18);
  const nameLen = buf.readUInt16LE(off + 26);
  const extraLen = buf.readUInt16LE(off + 28);
  let name = buf.toString('utf8', off + 30, off + 30 + nameLen);
  const dataStart = off + 30 + nameLen + extraLen;
  const comp = buf.subarray(dataStart, dataStart + compSize);
  if (name.endsWith('extension.js') || name.endsWith('app.js')) {
    let content = method === 0 ? comp : zlib.inflateRawSync(comp);
    const has = content.includes('Custom extension repository');
    console.log(name, has ? '-> has label' : '-> OLD/missing label');
    const m = content.toString().match(/="(Custom extension repository[^"]*)"/);
    if (m) console.log('   label:', m[1]);
  }
  // next entry
  off = buf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), dataStart + compSize);
}
console.log('done');
