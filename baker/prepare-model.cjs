const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');

const data = fs.readFileSync(process.argv[2] || path.join(__dirname, 'mesh.raw'));
if (data.readUInt32LE() !== 0x51334733 || data.readUInt32LE(8) !== 17) {
  throw new Error('请使用带剖面网格的住宅模型');
}
const out = path.resolve(__dirname, '..', 'assets', 'model.gz');
fs.writeFileSync(out, gzipSync(data, { level: 9 }));
