// Press-to-talk Asr adapter. Interim snapshots never execute commands.
function createAsrRecognition(browser) {
  if (!browser.document?.querySelector('meta[name="qiguang-asr"]')) return null;
  const Audio = browser.AudioContext || browser.webkitAudioContext;
  if (!Audio || !browser.navigator?.mediaDevices?.getUserMedia) return null;
  const sampleRate = 16000;
  function wav(chunks, count, inputRate) {
    const source = new Float32Array(count);
    let i = 0;
    for (const chunk of chunks) { source.set(chunk, i); i += chunk.length; }
    const step = inputRate / sampleRate, size = Math.floor(count / step);
    const data = new DataView(new ArrayBuffer(44 + size * 2));
    const label = (offset, text) => [...text].forEach((c, i) => data.setUint8(offset + i, c.charCodeAt(0)));
    label(0, 'RIFF'); data.setUint32(4, 36 + size * 2, true); label(8, 'WAVE');
    label(12, 'fmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
    data.setUint32(24, sampleRate, true); data.setUint32(28, sampleRate * 2, true);
    data.setUint16(32, 2, true); data.setUint16(34, 16, true); label(36, 'data'); data.setUint32(40, size * 2, true);
    for (let i = 0; i < size; i++) {
      const start = i * step, end = (i + 1) * step;
      let sum = 0;
      for (let j = Math.floor(start); j < end && j < count; j++) sum += source[j] * (Math.min(j + 1, end) - Math.max(j, start));
      data.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, sum / step)) * 32767), true);
    }
    return data.buffer;
  }
  return class AsrRecognition {
    static finalTimeout = 20000;
    chunks = [];
    count = 0;
    voice = 0;
    lastVoice = 0;
    quiet = 0;
    previewAt = 0;
    closed = false;
    stopping = false;
    async start() {
      try {
        this.context = new Audio();
        const resumed = this.context.resume();
        const opening = browser.navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false});
        const [stream] = await Promise.all([opening.then(s => {
          if (this.closed || this.stopping) s.getTracks().forEach(t => t.stop());
          else this.stream = s;
          return s;
        }), resumed]);
        if (this.closed || this.stopping) return;
        this.rate = this.context.sampleRate;
        this.source = this.context.createMediaStreamSource(stream);
        this.processor = this.context.createScriptProcessor(2048, 1, 1);
        this.processor.onaudioprocess = e => {
          e.outputBuffer.getChannelData(0).fill(0);
          this.collect(e.inputBuffer.getChannelData(0));
        };
        this.source.connect(this.processor);
        this.processor.connect(this.context.destination);
        this.onstart?.();
      } catch (err) {
        const code = ['NotAllowedError','SecurityError'].includes(err?.name) ? 'not-allowed' : 'audio-capture';
        this.finish(null, code);
      }
    }
    collect(data) {
      if (this.closed || this.stopping) return;
      let square = 0, sum = 0;
      for (const n of data) { square += n * n; sum += n; }
      const level = Math.sqrt(Math.max(0, square/data.length - (sum/data.length)**2));
      const voiced = level > 0.0045;
      this.chunks.push(new Float32Array(data));
      this.count += data.length;
      if (voiced) {
        this.voice += data.length;
        this.lastVoice = this.count;
        this.quiet = 0;
        if (!this.heard && this.voice > this.rate * .10) { this.heard = true; this.onspeechstart?.(); }
      } else if (this.heard) this.quiet += data.length;
      if (!this.heard) {
        // Keep a small lead-in without submitting a long quiet buffer.
        if (!voiced && this.voice && this.count - this.lastVoice > this.rate * .26) this.voice = 0;
        while (this.count > this.rate * .36 && !this.voice) this.count -= this.chunks.shift().length;
        return;
      }
      if (this.quiet >= this.rate * .46 || this.count + data.length >= this.rate * 15) { this.stop(); return; }
      if (voiced && !this.preview && this.count >= this.rate * .86 && this.count - this.previewAt >= this.rate * .68 && this.voice > this.rate * .60) {
        this.previewAt = this.count;
        this.preview = this.request(false).then(text => {
          if (!this.closed && !this.stopping && text) this.emit(text,false);
        }).catch(() => {}).finally(() => { this.preview = null; });
      }
    }
    async request(final) {
      const controller = new browser.AbortController();
      this.requestController = controller;
      const timeout = browser.setTimeout(() => controller.abort(), final ? 18000 : 6000);
      try {
        const response = await browser.fetch('/voice/transcribe' + (final ? '' : '?partial=1'), {
          method:'POST', credentials:'same-origin', headers:{'Content-Type':'audio/wav'},
          body:wav(this.chunks, this.count, this.rate), signal:controller.signal,
        });
        if (!response.ok) throw new Error(response.status === 429 ? 'voice-busy' : 'voice-engine');
        return (await response.json()).text || '';
      } finally {
        browser.clearTimeout(timeout);
        if (this.requestController === controller) this.requestController = null;
      }
    }
    release() {
      if (this.processor) { this.processor.onaudioprocess = null; this.processor.disconnect(); }
      this.source?.disconnect();
      this.stream?.getTracks().forEach(t => t.stop());
      if (this.context) this.context.close().catch(() => {});
      this.processor = this.source = this.stream = this.context = null;
    }
    emit(transcript,isFinal) {
      this.onresult?.({results:[Object.assign([{transcript}],{isFinal})]});
    }
    finish(text, error) {
      if (this.closed) return;
      this.abort();
      if (error) this.onerror?.({error});
      else if (text) this.emit(text, true);
      this.onend?.();
    }
    async stop() {
      if (this.closed || this.stopping) return;
      this.stopping = true;
      this.release();
      if (!this.heard) { this.finish(); return; }
      this.onspeechend?.();
      try {
        this.requestController?.abort(); // No obsolete draft may delay the final decode.
        await this.preview;
        if (!this.closed) this.finish(await this.request(true));
      } catch (err) { this.finish(null, err?.message === 'voice-busy' ? 'voice-busy' : 'voice-engine'); }
    }
    abort() {
      this.closed = true;
      this.requestController?.abort();
      this.release();
      this.chunks = [];
    }
  };
}
