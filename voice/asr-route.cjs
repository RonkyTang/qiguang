const simplify = require('./opencc/t2cn.cjs').Converter({from:'t',to:'cn'});
const maxSize = 44 + 15 * 32000;
function validate(wav) {
  if (wav.length < 44 || wav.length > maxSize || wav.length % 2 ||
      wav.toString('ascii',0,4) !== 'RIFF' || wav.readUInt32LE(4) !== wav.length-8 ||
      wav.toString('ascii',8,16) !== 'WAVEfmt ' || wav.readUInt32LE(16) !== 16 ||
      wav.readUInt16LE(20) !== 1 || wav.readUInt16LE(22) !== 1 || wav.readUInt32LE(24) !== 16000 ||
      wav.readUInt32LE(28) !== 32000 || wav.readUInt16LE(32) !== 2 || wav.readUInt16LE(34) !== 16 ||
      wav.toString('ascii',36,40) !== 'data' || wav.readUInt32LE(40) !== wav.length-44) return null;
  let voiceFrames = 0;
  for(let start=44; start+640<=wav.length; start+=640){
    let sum=0, square=0;
    for(let i=start; i<start+640; i+=2){const n=wav.readInt16LE(i); sum+=n; square+=n*n;}
    if(square/320 - (sum/320)**2 > 115**2 && ++voiceFrames >= 5) break;
  }
  return {silent:voiceFrames<5, seconds:(wav.length-44)/32000};
}
// Keep 180 ms after the last voiced frame. Excess silence can change a short room name.
function trimTail(wav) {
  let end=wav.length;
  for (;end>=684;end-=640) {
    let energy=0;
    for(let i=end-640;i<end;i+=2) energy+=wav.readInt16LE(i)**2;
    if(energy>320*80**2) break;
  }
  return wav.subarray(44,end+5760);
}
function createAsrRoute(endpoint, fetcher = fetch) {
  const url=new URL(endpoint);
  let busy=0;
  return async (req,res,host) => {
    const reply = (status, body) => {
      if (res.destroyed) return;
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).end(JSON.stringify(body));
    };
    if (req.headers.origin !== `http://${host}` || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return reply(403,{});
    if (req.headers['content-type'] !== 'audio/wav') return reply(415,{});
    const len = Number(req.headers['content-length']);
    if (!Number.isInteger(len) || len<44 || len>maxSize) return reply(413,{});
    if (busy >= 2) return reply(429,{});
    busy++;
    const abort=new AbortController();
    const cancel=()=>abort.abort();
    const timer=setTimeout(()=>{cancel(); if (!req.complete) req.destroy();},19000);
    res.once('close',cancel);
    try {
      const chunks=[];
      let total=0;
      for await (const chunk of req) {
        total+=chunk.length;
        if (total>len) {req.destroy(); return;}
        chunks.push(chunk);
      }
      const wav=Buffer.concat(chunks,total), info=validate(wav);
      if (total!==len || !info) return reply(400,{});
      if (info.silent) return reply(200,{text:''});
      const result=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/octet-stream'},
        body:trimTail(wav),signal:abort.signal,redirect:'error'});
      if (!result.ok) return reply(502,{});
      const {text}=await result.json();
      if (typeof text !== 'string') return reply(502,{});
      const simplified=simplify(text).replace(/\s+/g,' ').trim()
        .replace(/^住卧(?=[。！？!?]*$)/u,'主卧');
      // Unusually repetitive or very long output is not a trustworthy short command.
      const questionable = simplified.length>180 || /(.{2,18})\1{2,}/u.test(simplified);
      reply(200,{text:questionable?'':simplified});
    } catch {
      reply(abort.signal.aborted?504:502,{});
    } finally {
      res.off('close',cancel);
      clearTimeout(timer);
      busy--;
    }
  };
}
module.exports = {createAsrRoute,validate};
