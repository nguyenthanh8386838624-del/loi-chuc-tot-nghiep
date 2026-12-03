FROM node:22-bookworm-slim

WORKDIR /app

# Install native build dependencies in case prebuilds are unavailable
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* bun.lock* ./
RUN npm install --no-audit --no-fund --legacy-peer-deps

COPY . .

RUN npm run build

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/app/data \
    DB_PATH=/app/data/graduation.sqlite \
    UPLOADS_DIR=/app/data/uploads \
    BACKUP_DIR=/app/backups \
    BACKUP_RETENTION_DAYS=30

RUN mkdir -p /app/data /app/backups

EXPOSE 3000

VOLUME ["/app/data", "/app/backups"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.ts"]
