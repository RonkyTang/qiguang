FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
COPY server/serve.cjs server/config-db.cjs server/model-proxy.cjs server/music-proxy.cjs ./server/
COPY dist/栖光-实景住宅.html ./dist/
COPY voice/README.md voice/asr-route.cjs voice/tts-route.cjs ./voice/
COPY voice/opencc/ ./voice/opencc/
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 8756
HEALTHCHECK --interval=30s --start-period=10s --start-interval=2s --timeout=4s --retries=3 \
  CMD ["node", "server/serve.cjs", "--container", "--healthcheck"]
CMD ["node", "server/serve.cjs", "--container"]
