const fs = require('fs');
const { gzipSync } = require('zlib');
const data = fs.readFileSync(process.argv[2] || 'mesh.raw');
if (data.readUInt32LE() !== 0x51334733 || data.readUInt32LE(8) !== 17)
  throw new Error('请使用带剖面网格的住宅模型');
fs.writeFileSync('model.gz', gzipSync(data, { level: 9 }));
