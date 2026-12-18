FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
WORKDIR /app
ARG SENSEVOICE_MODEL_URL=https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/2365baeacb507f821a0c8120fcee3d484dba7a07/model.int8.onnx?download=true
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-fund --no-audit --fetch-retries=3 \
 && node -e "require('sherpa-onnx-node')"
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && curl -fL --retry 5 --retry-all-errors --connect-timeout 20 --max-time 900 "$SENSEVOICE_MODEL_URL" -o model.int8.onnx \
 && echo 'c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51  model.int8.onnx' | sha256sum -c - \
 && rm -rf /var/lib/apt/lists/*
COPY tokens.txt server.cjs ./
RUN echo 'f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc  tokens.txt' | sha256sum -c -
USER node
HEALTHCHECK --interval=30s --start-period=12s --start-interval=1s --timeout=4s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:8080/health').then(r=>{if(!r.ok)process.exitCode=1})"]
CMD ["node","server.cjs"]
