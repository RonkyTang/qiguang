const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const fromRoot = (rel) => path.join(root, rel);
const get = (rel) => fs.readFileSync(fromRoot(rel), 'utf8');
const b64 = (rel) => fs.readFileSync(fromRoot(rel)).toString('base64');

const sprite = get('assets/icons.svg');
let src = get('src/shell.html');

const parts = {
  __CAT__: b64('assets/cancan.webp'),
  '/*CAT*/': [
    'src/cat/cat-walk.js',
    'src/cat/cat-life.js',
    'src/cat/cat-audio.js',
    'src/cat/cat-model.js',
    'src/cat/dog-model.js',
    'src/cat/cat-render.js',
    'src/cat/cat.js',
  ]
    .map(get)
    .join('\n')
    .replace('__COAT__', () => b64('assets/coat.webp')),
  __ART__: b64('assets/still.webp'),
  __ICONS__: sprite,
  '/*STYLE*/': [
    'src/styles/style.css',
    'src/styles/weather.css',
    'src/styles/resident-ui.css',
    'src/styles/immersive.css',
  ]
    .map(get)
    .join('\n'),
  '/*WEATHER*/': get('src/app/weather.js'),
  '/*ENGINE*/': ['src/app/config-store.js', 'src/app/roster.js', 'src/app/festivals.js', 'src/app/engine.js', 'src/resident/resident-queue.js'].map(get).join('\n'),
  '/*CASES*/': get('src/app/cases.js'),
  '/*OPTICS*/': get('src/scene/optics.js'),
  '/*ORBIT*/':
    [
      'src/resident/resident-ui.js',
      'src/resident/human-nav.js',
      'src/resident/human-head.js',
      'src/resident/human-render.js',
      'src/resident/resident-life.js',
      'src/resident/resident-view.js',
      'src/resident/resident-props.js',
      'src/scene/festival-decor.js',
      'src/scene/smart-fixtures.js',
      'src/scene/curtains.js',
    ]
      .map(get)
      .join('\n') +
    '\nconst residentUI = createResidentUI();\n\n' +
    get('src/scene/orbit.js').replace('__MODEL__', () => b64('assets/model.gz')),
  '/*APP*/': [
    'src/speech/local-speech.js',
    'src/speech/asr-speech.js',
    'src/speech/wake.js',
    'src/speech/speech.js',
    'src/speech/tts.js',
    'src/app/music-player.js',
    'src/app/model-command.js',
    'src/app/assistant.js',
    'src/app/app.js',
  ]
    .map(get)
    .join('\n'),
  '/*PLAN*/': get('src/scene/floorplan.js'),
  __RESIDENT__: b64('assets/resident.webp'),
  __LICENSE__: get('LICENSE-icons.txt'),
};

for (const [k, v] of Object.entries(parts)) src = src.replace(k, () => v);

const bundleRuntime = require(fromRoot('voice/runtime.cjs'));
const payload = (id, rel) =>
  `<script type="application/octet-stream" id="${id}">${(id === 'offlineVoiceRuntime'
    ? Buffer.from(bundleRuntime(get(rel)))
    : fs.readFileSync(fromRoot(rel))
  ).toString('base64')}</script>`;

src = src.replace('<script>', () => payload('offlineVoiceRuntime', 'voice/vosk.js') + '<script>');
new Function(src.match(/<script>([\s\S]+?)<\/script>/)[1]);

const outDir = fromRoot('dist');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, '栖光-实景住宅.html');
fs.writeFileSync(outFile, src);
console.log(`Built ${path.relative(root, outFile)} (${src.length} bytes)`);
