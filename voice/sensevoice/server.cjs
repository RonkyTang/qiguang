const {createServer} = require('node:http');
const {OfflineRecognizer} = require('sherpa-onnx-node');
const recognizer = new OfflineRecognizer({
  featConfig: {sampleRate:16000, featureDim:80},
  modelConfig: {
    senseVoice:{model:'model.int8.onnx',language:'auto',useInverseTextNormalization:1},
    tokens:'tokens.txt', numThreads:4, provider:'cpu', debug:0,
  },
  decodingMethod:'greedy_search',
});
function decode(pcm) {
  const samples = new Float32Array(pcm.length/2);
  for(let i=0;i<samples.length;i++) samples[i]=pcm.readInt16LE(i*2)/32768;
  const stream=recognizer.createStream();
  stream.acceptWaveform({samples,sampleRate:16000});
  recognizer.decode(stream);
  return recognizer.getResult(stream).text.replace(/<\|[^|]+\|>/g,'').trim();
}
// Warm up once before accepting requests. Only the web gateway can reach this service.
decode(Buffer.alloc(16000));
createServer({requestTimeout:5000},async(req,res)=>{
  res.setHeader('Content-Type','application/json');
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET' && req.url==='/health') return res.end('{"status":"ok"}');
  const size=Number(req.headers['content-length']);
  if(req.method!=='POST'||req.url!=='/decode'||req.headers['content-type']!=='application/octet-stream'||
     !Number.isInteger(size)||size<3200||size>480000||size%2) return res.writeHead(400).end();
  try {
    const chunks=[];
    for await (const chunk of req) chunks.push(chunk);
    if(!res.destroyed) res.end(JSON.stringify({text:decode(Buffer.concat(chunks))}));
  } catch {res.writeHead(500).end();}
}).listen(8080,'0.0.0.0');
