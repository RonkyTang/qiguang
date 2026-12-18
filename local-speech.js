// Embedded Vosk Mandarin recognition. Audio remains in this browser.
// The adapter exposes the small SpeechRecognition event surface used by speech.js.
function createLocalRecognition(browser, dependencies = {}) {
  const doc = browser.document;
  const Audio = browser.AudioContext || browser.webkitAudioContext;
  if (!doc?.getElementById('offlineVoiceRuntime') || !browser.navigator?.mediaDevices?.getUserMedia || !Audio) return null;
  let modelPromise;
  const decode = (text, type) => {
    const parts = [];
    for (let i = 0; i < text.length; i += 1048576) {
      const binary = browser.atob(text.slice(i, i + 1048576));
      const bytes = new Uint8Array(binary.length);
      for (let j = 0; j < bytes.length; j++) bytes[j] = binary.charCodeAt(j);
      parts.push(bytes);
    }
    return new Blob(parts, { type });
  };
  const loadModel = dependencies.loadModel || (() => {
    if (modelPromise) return modelPromise;
    modelPromise = (async () => {
      if (!browser.Vosk) {
        const runtimeURL = URL.createObjectURL(decode(doc.getElementById('offlineVoiceRuntime').textContent.trim(), 'text/javascript'));
        try {
          await new Promise((resolve, reject) => {
            const script = doc.createElement('script');
            script.src = runtimeURL;
            script.onload = () => { script.remove(); resolve(); };
            script.onerror = () => { script.remove(); reject(new Error('voice-model')); };
            doc.head.append(script);
          });
        } finally { URL.revokeObjectURL(runtimeURL); }
      }
      const archive = new URL('/voice/model-cn.tar.gz', browser.location.href).href;
      let model;
      try {
        model = new browser.Vosk.Model(archive, -1);
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('voice-model')), 90000);
          const done = (error) => { clearTimeout(timeout); error ? reject(error) : resolve(); };
          model.on('load', message => done(message.result ? null : new Error('voice-model')));
          model.on('error', () => done(new Error('voice-model')));
        });
        return model;
      } catch (error) { model?.terminate(); throw error; }
    })().catch(error => { modelPromise = null; throw error; });
    return modelPromise;
  });
  return class LocalRecognition {
    static offline = true;
    closed = false;
    stopping = false;
    samples = 0;
    voiceSamples = 0;
    quietSamples = 0;
    started = false;
    releaseAudio() {
      if (this.processor) { this.processor.onaudioprocess = null; this.processor.disconnect(); }
      this.source?.disconnect();
      this.stream?.getTracks().forEach(track => track.stop());
      this.stream = null;
      if (this.context) { this.context.close().catch(() => {}); this.context = null; }
    }
    dispose() { this.releaseAudio(); this.recognizer?.remove(); this.recognizer = null; }
    error(code) {
      if (this.closed) return;
      this.closed = true;
      this.dispose();
      this.onerror?.({ error: code });
      this.onend?.();
    }
    start() {
      // Resume inside the click gesture. The microphone opens only once the model is ready.
      this.context = new Audio();
      const resumed = this.context.resume();
      Promise.all([loadModel(), resumed]).then(async ([model]) => {
        if (this.closed) return;
        const stream = await browser.navigator.mediaDevices.getUserMedia({
          video: false, audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
        });
        if (this.closed) { stream.getTracks().forEach(track => track.stop()); return; }
        this.stream = stream;
        const rate = this.context.sampleRate;
        this.recognizer = new model.KaldiRecognizer(rate);
        this.recognizer.on('error', () => this.error('voice-engine'));
        this.recognizer.on('partialresult', message => {
          if (this.closed || this.stopping) return;
          const text = this.clean(message.result.partial);
          if (text) this.emit(text, false);
        });
        this.recognizer.on('result', message => {
          if (this.closed) return;
          const text = this.clean(message.result.text);
          if (!text && !this.stopping) return;
          // Decoder endpoint and explicit stop both produce the same single final.
          this.closed = true;
          this.dispose();
          if (text) this.emit(text, true);
          this.onend?.();
        });
        this.source = this.context.createMediaStreamSource(stream);
        this.processor = this.context.createScriptProcessor(4096, 1, 1);
        this.processor.onaudioprocess = event => {
          if (this.closed || this.stopping) return;
          const buffer = event.inputBuffer, data = buffer.getChannelData(0);
          const output = event.outputBuffer;
          for (let channel = 0; channel < output.numberOfChannels; channel++) output.getChannelData(channel).fill(0);
          // Endpointing is time-based at the actual device rate. Silence is never submitted.
          let energy = 0;
          for (let i = 0; i < data.length; i++) energy += data[i] * data[i];
          const speaking = Math.sqrt(energy / data.length) > 0.006;
          this.samples += data.length;
          if (speaking) {
            this.voiceSamples += data.length;
            this.quietSamples = 0;
            if (!this.started && this.voiceSamples > rate * 0.08) { this.started = true; this.onspeechstart?.(); }
          } else if (this.started) this.quietSamples += data.length;
          try { this.recognizer.acceptWaveform(buffer); }
          catch { this.error('voice-engine'); return; }
          if (this.started && this.quietSamples > rate * 1.15) this.stop();
        };
        this.source.connect(this.processor);
        // ScriptProcessor must reach the destination to receive callbacks. Its output stays zero.
        this.processor.connect(this.context.destination);
        this.onstart?.();
      }).catch(error => this.error(error?.name === 'NotAllowedError' ? 'not-allowed' :
        ['NotFoundError', 'NotReadableError'].includes(error?.name) ? 'audio-capture' :
        error?.message === 'voice-model' ? 'voice-model' : 'voice-engine'));
    }
    clean(text) { return String(text || '').replace(/\s+/g, '').trim(); }
    emit(transcript, isFinal) {
      this.onresult?.({ results: [Object.assign([{ transcript }], { isFinal })] });
    }
    stop() {
      if (this.closed || this.stopping) return;
      this.stopping = true;
      this.releaseAudio();
      if (!this.recognizer) { this.closed = true; this.onend?.(); return; }
      this.onspeechend?.();
      try { this.recognizer.retrieveFinalResult(); }
      catch { this.error('voice-engine'); }
    }
    abort() {
      if (this.closed) return;
      this.closed = true;
      this.dispose();
    }
  };
}
