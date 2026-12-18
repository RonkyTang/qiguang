const fs = require('fs');
const assert = require('node:assert/strict');
const r = new Function(
  fs.readFileSync('engine.js', 'utf8') +
    '\n' +
    fs.readFileSync('cases.js', 'utf8') +
    '\nreturn {runChecks,parse,machine};',
)();
const res = r.runChecks();
console.log(res.map((g) => [g.name, g.passed, g.total, g.failed]));
console.log(
  'total',
  res.reduce((t, g) => t + g.total, 0),
);
if (res.some((g) => g.failed.length)) process.exitCode = 1;
assert.deepEqual(r.parse('你好小七，请你帮我把客厅的窗帘关上。'), r.parse('关闭客厅窗帘'));
assert.equal(r.parse('你好小七，不要关客厅窗帘。').kind,'invalid');
assert.equal(r.parse('小七把客厅窗帘关上').kind,'invalid');
for (let x of process.argv.slice(2)) console.log(x, r.parse(x));
