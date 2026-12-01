# Claude Chat para Home Assistant — criado por IA (Claude)
# Imagem Debian (glibc), necessária para o executável nativo do Claude Agent SDK.
FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    HOME=/data \
    PORT=8099 \
    DISABLE_AUTOUPDATER=1

# bsdutils traz o comando `script` (pseudo-terminal para o início de sessão).
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates bsdutils ripgrep \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY app/package.json app/package-lock.json ./
# O npm instala também a variante musl do executável: não é precisa em Debian.
RUN npm ci --omit=dev --no-audit --no-fund \
    && rm -rf node_modules/@anthropic-ai/claude-agent-sdk-linux-*-musl \
    && npm cache clean --force

COPY app/ ./

CMD ["node", "/app/server.mjs"]
