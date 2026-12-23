const { execFileSync } = require('node:child_process');
const path = require('node:path');

const suites = [
  'engine.test.cjs',
  'curtain.test.cjs',
  'speech.test.cjs',
  'tts.test.cjs',
  'assistant.test.cjs',
  'model-command.test.cjs',
  'camera.test.cjs',
  'human-nav.test.cjs',
  'resident.test.cjs',
  'resident-contact.test.cjs',
  'resident-coop.test.cjs',
  'cat-walk.test.cjs',
  'cat-route.test.cjs',
  'cat-tail.test.cjs',
  'cat-life.test.cjs',
  'cat-coop.test.cjs',
  'roster.test.cjs',
  'festivals.test.cjs',
  'music.test.cjs',
];

let failed = 0;
for (const file of suites) {
  process.stdout.write(`▶ ${file} ... `);
  try {
    execFileSync(process.execPath, [path.join(__dirname, file)], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    console.log('PASS');
  } catch (err) {
    failed++;
    console.log('FAIL');
    if (err.stdout?.length) process.stdout.write(err.stdout);
    if (err.stderr?.length) process.stderr.write(err.stderr);
  }
}

console.log(`\nUnit suites: ${suites.length - failed} / ${suites.length} passed`);
if (failed) process.exit(1);
