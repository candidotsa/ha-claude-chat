# Claude Chat for Home Assistant — created by AI (Claude)
# Debian image (glibc), needed by the native executable of the Claude Agent SDK.
FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    HOME=/data \
    PORT=8099 \
    DISABLE_AUTOUPDATER=1

# bsdutils provides the `script` command (pseudo-terminal for signing in).
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates bsdutils ripgrep \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY app/package.json app/package-lock.json ./
# npm also installs the musl build of the executable, which Debian does not need.
RUN npm ci --omit=dev --no-audit --no-fund \
    && rm -rf node_modules/@anthropic-ai/claude-agent-sdk-linux-*-musl \
    && npm cache clean --force

COPY app/ ./

CMD ["node", "/app/server.mjs"]
