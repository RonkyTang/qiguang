const fs = require('fs'),
  get = (path) => fs.readFileSync(path, 'utf8');
const sprite = get('icons.svg');
let src = get('shell.html');
const parts = {
  __CAT__: fs.readFileSync('cancan.webp').toString('base64'),
  '/*CAT*/': [
    'cat-walk.js',
    'cat-life.js',
    'cat-audio.js',
    'cat-model.js',
    'cat-render.js',
    'cat.js',
  ]
    .map(get)
    .join('\n')
    .replace('__COAT__', () => fs.readFileSync('coat.webp').toString('base64')),
  __ART__: fs.readFileSync('still.webp').toString('base64'),
  __ICONS__: sprite,
  '/*STYLE*/': get('style.css') + '\n' + get('weather.css') + '\n' + get('resident-ui.css') + '\n' + get('immersive.css'),
  '/*WEATHER*/': get('weather.js'),
  '/*ENGINE*/': get('engine.js') + '\n' + get('resident-queue.js'),
  '/*CASES*/': get('cases.js'),
  '/*OPTICS*/': get('optics.js'),
  '/*ORBIT*/':
    [
      'resident-ui.js',
      'human-nav.js',
      'human-head.js',
      'human-render.js',
      'resident-life.js',
      'resident-view.js',
      'resident-props.js',
      'curtains.js',
    ]
      .map(get)
      .join('\n') +
    '\nconst residentUI = createResidentUI();\n' +
    '\n' +
    get('orbit.js').replace('__MODEL__', () => fs.readFileSync('model.gz').toString('base64')),
  '/*APP*/': ['local-speech.js', 'asr-speech.js', 'speech.js', 'assistant.js', 'app.js'].map(get).join('\n'),
  '/*PLAN*/': get('floorplan.js'),
  __RESIDENT__: fs.readFileSync('resident.webp').toString('base64'),
  __LICENSE__: get('LICENSE-icons.txt'),
};
for (const [k, v] of Object.entries(parts)) src = src.replace(k, () => v);
const payload = (id, file) => `<script type="application/octet-stream" id="${id}">${(id==='offlineVoiceRuntime' ? Buffer.from(require('./voice/runtime.cjs')(get(file))) : fs.readFileSync(file)).toString('base64')}</script>`;
src = src.replace('<script>', () => payload('offlineVoiceRuntime', 'voice/vosk.js') + '<script>');
new Function(src.match(/<script>([\s\S]+?)<\/script>/)[1]);
console.log(src.length);
fs.writeFileSync('栖光-实景住宅.html', src);
