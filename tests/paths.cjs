const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DIST_HTML = path.join(ROOT, 'dist', '栖光-实景住宅.html');

const FILES = {
  'shell.html': 'src/shell.html',
  'engine.js': 'src/app/engine.js',
  'config-store.js': 'src/app/config-store.js',
  'roster.js': 'src/app/roster.js',
  'festivals.js': 'src/app/festivals.js',
  'festival-decor.js': 'src/scene/festival-decor.js',
  'cases.js': 'src/app/cases.js',
  'app.js': 'src/app/app.js',
  'music-player.js': 'src/app/music-player.js',
  'model-command.js': 'src/app/model-command.js',
  'assistant.js': 'src/app/assistant.js',
  'weather.js': 'src/app/weather.js',
  'orbit.js': 'src/scene/orbit.js',
  'optics.js': 'src/scene/optics.js',
  'curtains.js': 'src/scene/curtains.js',
  'floorplan.js': 'src/scene/floorplan.js',
  'human-head.js': 'src/resident/human-head.js',
  'human-render.js': 'src/resident/human-render.js',
  'human-nav.js': 'src/resident/human-nav.js',
  'resident-queue.js': 'src/resident/resident-queue.js',
  'resident-life.js': 'src/resident/resident-life.js',
  'resident-view.js': 'src/resident/resident-view.js',
  'resident-props.js': 'src/resident/resident-props.js',
  'resident-ui.js': 'src/resident/resident-ui.js',
  'cat.js': 'src/cat/cat.js',
  'cat-model.js': 'src/cat/cat-model.js',
  'dog-model.js': 'src/cat/dog-model.js',
  'cat-render.js': 'src/cat/cat-render.js',
  'cat-walk.js': 'src/cat/cat-walk.js',
  'cat-life.js': 'src/cat/cat-life.js',
  'cat-audio.js': 'src/cat/cat-audio.js',
  'speech.js': 'src/speech/speech.js',
  'asr-speech.js': 'src/speech/asr-speech.js',
  'local-speech.js': 'src/speech/local-speech.js',
  'wake.js': 'src/speech/wake.js',
  'tts.js': 'src/speech/tts.js',
  'model.gz': 'assets/model.gz',
};

const resolveFile = (name) => path.join(ROOT, FILES[name] || name);
const readBuffer = (name) => fs.readFileSync(resolveFile(name));
const readText = (name) => fs.readFileSync(resolveFile(name), 'utf8');

module.exports = { ROOT, DIST_HTML, resolveFile, readBuffer, readText };
