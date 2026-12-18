const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const phrases=['关闭所有的灯','关闭客厅窗帘','打开客厅灯'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream']});
 try {
 const page=await browser.newPage({viewport:{width:950,height:650}});
 page.on('pageerror',e=>console.log('pageerror',e.message.slice(0,500)));page.on('requestfailed',r=>console.log('requestfailed',r.url(),r.failure()?.errorText));
 page.on('console',m=>{if(m.type()==='error'||m.text().includes('Vosk')) console.log(m.text().slice(0,300))});
 await page.addInitScript(()=>{
   window.webkitSpeechRecognition=window.SpeechRecognition=class {start(){throw Error('Online recognition forbidden')}};
   window.tracks=[];
   navigator.mediaDevices.getUserMedia=async()=>{
    const ctx=new AudioContext();await ctx.resume();
    const src=ctx.createBufferSource(),dest=ctx.createMediaStreamDestination();
    src.buffer=await ctx.decodeAudioData(Uint8Array.from(atob(window.wav),s=>s.charCodeAt(0)).buffer);
    src.connect(dest);src.start(ctx.currentTime+.45);window.tracks.push(...dest.stream.getTracks());return dest.stream;
   };
 });
 
 await page.goto(process.env.TEST_URL||'http://127.0.0.1:8756/');
 
 await page.evaluate(async()=>{await orbitReady;residentUI.prefs.mode='instant'; residentUI.prefs.auto=false;});
 const modelUrl='http://127.0.0.1:8756/voice/model-cn.tar.gz';
 const model=await page.evaluate(async url=>{
  const runtime=atob(document.querySelector('#offlineVoiceRuntime').textContent.trim());
  const blob=new Blob([Uint8Array.from(runtime,c=>c.charCodeAt(0))],{type:'text/javascript'});
  await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=URL.createObjectURL(blob);script.onload=resolve;script.onerror=reject;document.head.append(script)});
  return true;
 },modelUrl);
 assert(model);
 const phrases=['打开窗帘','主卧','关闭所有的灯','关闭客厅窗帘','打开客厅灯'];
 const results=[];
 for(const text of phrases){
   const wav=fs.readFileSync(path.join(process.env.WAV_DIR||path.join(__dirname,'../../voice'),text+'.wav'));
   const transcript=await page.evaluate(async({url,data})=>{
    const audio=await new AudioContext().decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
    const model=await new Promise((resolve,reject)=>{const m=new Vosk.Model(url,-1);m.on('load',e=>e.result?resolve(m):reject(Error('model')));m.on('error',reject)});
    const rec=new model.KaldiRecognizer(audio.sampleRate);let heard='';
    rec.on('result',e=>{heard=e.result.text});
    for(let offset=0;offset<audio.length;offset+=4096){const n=Math.min(4096,audio.length-offset),buffer=new AudioBuffer({length:n,numberOfChannels:1,sampleRate:audio.sampleRate});buffer.getChannelData(0).set(audio.getChannelData(0).subarray(offset,offset+n));rec.acceptWaveform(buffer);}
    rec.retrieveFinalResult();await new Promise(r=>setTimeout(r,1200));
    rec.remove();model.terminate();return heard.replace(/\s/g,'');
   },{url:modelUrl,data:wav.toString('base64')});
   console.log(text,'=>',transcript);results.push(transcript);
 }
 assert.deepEqual(results,phrases);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
