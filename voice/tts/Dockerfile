FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-fund --no-audit --foreground-scripts=false

RUN apt-get update \
 && apt-get install -y --no-install-recommends -o Acquire::Retries=3 \
      espeak-ng open-jtalk open-jtalk-mecab-naist-jdic \
 && rm -rf /var/lib/apt/lists/*

# Pinned 5-language natural 22.05 kHz neural TTS models (~350 MB total, ~100-200 ms/sentence on CPU):
#   zh : csukuangfj/matcha-icefall-zh-baker + vocos-22khz-univ (72.1 + 51.4 MB, broadcast Mandarin female)
#   ja : shinshin86/aituber-onair-miko-voice-piper-plus (38.2 MB MIT mb-istft VITS + OpenJTalk pitch-accent prosody)
#   en : csukuangfj/vits-piper-en_US-amy-medium (63.2 MB, Piper 22.05 kHz)
#   ko : csukuangfj/vits-mimic3-ko_KO-kss_low (62.8 MB, Mimic3 22.05 kHz)
#   fr : csukuangfj/vits-piper-fr_FR-siwis-medium (63.2 MB, Piper 22.05 kHz)
ARG HF_PRIMARY="https://huggingface.co"
ARG HF_FALLBACK="https://hf-mirror.com"
ARG MS_FALLBACK="https://modelscope.cn/models"

RUN node -e ' \
  const fs = require("node:fs"); \
  const path = require("node:path"); \
  const crypto = require("node:crypto"); \
  const hf1 = process.env.HF_PRIMARY || "https://huggingface.co"; \
  const hf2 = process.env.HF_FALLBACK || "https://hf-mirror.com"; \
  const ms = process.env.MS_FALLBACK || "https://modelscope.cn/models"; \
  const ZH = "csukuangfj/matcha-icefall-zh-baker/resolve/abf1af1c3de4b00bedd20a3ef21467334bac55f6"; \
  const MS_ZH = "gomodels/sherpa/resolve/master/matcha-icefall-zh-baker"; \
  const JA = "shinshin86/aituber-onair-miko-voice-piper-plus/resolve/b7db1788bcab3ccaec6d3b541ba6195edab48e1f"; \
  const JA_RAW = "shinshin86/aituber-onair-miko-voice-piper-plus/raw/b7db1788bcab3ccaec6d3b541ba6195edab48e1f"; \
  const JA_VOICE = "ayousanz/piper-plus-base/resolve/3620ed788667cb76f08bd6cf2db8152c1f4c8bd1"; \
  const EN = "csukuangfj/vits-piper-en_US-amy-medium/resolve/79936839cc9409b1a752a45c629fe21639e1c1b2"; \
  const KO = "csukuangfj/vits-mimic3-ko_KO-kss_low/resolve/051cb2dc6afc643eee4b980d9d2cac9d6b15541c"; \
  const FR = "csukuangfj/vits-piper-fr_FR-siwis-medium/resolve/6b956227093bc8f9c05e5549508c4a510e97ef26"; \
  const files = [ \
    [[`${ms}/${MS_ZH}/model-steps-3.onnx`, `${hf2}/${ZH}/model-steps-3.onnx`, `${hf1}/${ZH}/model-steps-3.onnx`], "/app/models/zh/model-steps-3.onnx", "47be2d1fab9b6ae851d22c67ba4438a93f454aeb9dd0d061e0fa357ae19143f8"], \
    [[`${ms}/${MS_ZH}/vocos-22khz-univ.onnx`, `${hf1}/k2-fsa/sherpa-onnx-models/resolve/main/vocoder-models/vocos-22khz-univ.onnx`], "/app/models/zh/vocos-22khz-univ.onnx", "0574a135aa1db2de6e181050db2ec528496cacd4a4701fc5d7faf9f9804c0081"], \
    [[`${ms}/${MS_ZH}/lexicon.txt`, `${hf2}/${ZH}/lexicon.txt`, `${hf1}/${ZH}/lexicon.txt`], "/app/models/zh/lexicon.txt"], \
    [[`${ms}/${MS_ZH}/tokens.txt`, `${hf2}/${ZH}/tokens.txt`, `${hf1}/${ZH}/tokens.txt`], "/app/models/zh/tokens.txt"], \
    [[`${ms}/${MS_ZH}/phone.fst`, `${hf2}/${ZH}/phone.fst`, `${hf1}/${ZH}/phone.fst`], "/app/models/zh/phone.fst"], \
    [[`${ms}/${MS_ZH}/date.fst`, `${hf2}/${ZH}/date.fst`, `${hf1}/${ZH}/date.fst`], "/app/models/zh/date.fst"], \
    [[`${ms}/${MS_ZH}/number.fst`, `${hf2}/${ZH}/number.fst`, `${hf1}/${ZH}/number.fst`], "/app/models/zh/number.fst"], \
    [[`${hf2}/${JA}/sample-voice-v2.onnx`, `${hf1}/${JA}/sample-voice-v2.onnx`], "/app/models/ja/model.onnx", "20155a363e0a80ed425415d73c58c6f7559407b2ddca675811379719b45e5995"], \
    [[`${hf2}/${JA_RAW}/sample-voice-v2.onnx.json`, `${hf1}/${JA_RAW}/sample-voice-v2.onnx.json`], "/app/models/ja/model.onnx.json"], \
    [[`${hf2}/${JA_VOICE}/voice/mei_normal.htsvoice`, `${hf1}/${JA_VOICE}/voice/mei_normal.htsvoice`], "/app/models/ja/mei_normal.htsvoice", "f3be49a6838904a6c218790b64e07c3e83c1886e995dca284b413caab19184de"], \
    [[`${hf2}/${EN}/en_US-amy-medium.onnx`, `${hf1}/${EN}/en_US-amy-medium.onnx`], "/app/models/en/model.onnx", "fbaa8e36d8f26fe6f3ebb65cab461e629d8b37a5b7c5fb78fb64317db73e1c25"], \
    [[`${hf2}/${EN}/tokens.txt`, `${hf1}/${EN}/tokens.txt`], "/app/models/en/tokens.txt"], \
    [[`${hf2}/${KO}/ko_KO-kss_low.onnx`, `${hf1}/${KO}/ko_KO-kss_low.onnx`], "/app/models/ko/model.onnx", "552af73776a1c2a705d828e1435592419eb42b1de9cc2bcb3bb5bcf6efb90cd9"], \
    [[`${hf2}/${KO}/tokens.txt`, `${hf1}/${KO}/tokens.txt`], "/app/models/ko/tokens.txt"], \
    [[`${hf2}/${FR}/fr_FR-siwis-medium.onnx`, `${hf1}/${FR}/fr_FR-siwis-medium.onnx`], "/app/models/fr/model.onnx", "830f55d861ce7c8a442fd5593890ff5ee50c9d5efd4c4f42d24d537fe46d2d52"], \
    [[`${hf2}/${FR}/tokens.txt`, `${hf1}/${FR}/tokens.txt`], "/app/models/fr/tokens.txt"], \
  ]; \
  async function fetchOne(urls, dest, sha256) { \
    fs.mkdirSync(path.dirname(dest), { recursive: true }); \
    let lastErr; \
    for (const url of urls) { \
      for (let attempt = 1; attempt <= 2; attempt++) { \
        const ac = new AbortController(); \
        let timer = setTimeout(() => ac.abort(new Error("connect timeout")), 15000); \
        try { \
          const res = await fetch(url, { signal: ac.signal }); \
          clearTimeout(timer); \
          if (!res.ok) throw new Error(`HTTP ${res.status}`); \
          timer = setTimeout(() => ac.abort(new Error("download timeout")), 300000); \
          const buf = Buffer.from(await res.arrayBuffer()); \
          clearTimeout(timer); \
          if (sha256) { \
            const got = crypto.createHash("sha256").update(buf).digest("hex"); \
            if (got !== sha256) throw new Error(`SHA-256 mismatch: ${got} != ${sha256}`); \
          } \
          fs.writeFileSync(dest, buf); \
          console.log("OK", path.relative("/app/models", dest), `${(buf.length / 1048576).toFixed(1)}MB`); \
          return; \
        } catch (err) { \
          clearTimeout(timer); \
          lastErr = err; \
        } \
      } \
    } \
    throw new Error(`Failed ${dest}: ${lastErr?.message || lastErr}`); \
  } \
  (async () => { \
    for (const [urls, dest, sha] of files) await fetchOne(urls, dest, sha); \
  })().catch((e) => { console.error(e); process.exit(1); }); \
' \
 && chown -R node:node /app

COPY server.cjs ./

USER node
EXPOSE 8081
HEALTHCHECK --interval=5s --timeout=3s --start-period=60s --retries=12 \
  CMD node -e "fetch('http://127.0.0.1:8081/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.cjs"]
