FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
RUN npm init -y >/dev/null 2>&1 \
  && npm install --omit=dev --no-audit --no-fund @yakult-green-tea/qq-music-api@3.3.9 \
  && npm cache clean --force
COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh \
  && mkdir -p /app/.auth-state \
  && chown -R node:node /app/.auth-state
ENV NODE_ENV=production \
    PORT=3200 \
    QQ_AUTH_STATE_PATH=/app/.auth-state/qq-device.json \
    QQ_AUTH_SESSION_PATH=/app/.auth-state/qq-sessions.json \
    QQ_PLAYBACK_HINTS_ENABLED=1 \
    QQ_PLAYBACK_FALLBACK_ENABLED=1 \
    QQ_DISABLE_UPDATE_CHECK=true \
    AUTO_OPEN_EXPLORER=false
USER node
VOLUME ["/app/.auth-state"]
EXPOSE 3200
HEALTHCHECK --interval=30s --start-period=15s --start-interval=2s --timeout=5s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3200/login/channels',{signal:AbortSignal.timeout(3000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["/app/entrypoint.sh"]
